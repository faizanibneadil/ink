import { expect, type Page, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { deleteAccount, seedAccount, type TestAccount } from '../helpers/loginAs'

/*
 * The landing page's note (src/components/Frontend/LandingNote.tsx): an empty note ready to write in, saved
 * while the address stays `/`.
 */

const BASE = 'http://localhost:3000'
const RUN = Date.now().toString(36)
const member: TestAccount = {
  password: 'e2e-pass-1234',
  role: 'user',
  username: `e2e-landing-${RUN}`,
}

const editor = (page: Page) => page.locator('.bn-editor')
const note = (page: Page) => page.getByRole('region', { name: 'Your note' })

/** The next save that succeeds: the page itself says nothing about saving. */
const nextSave = (page: Page) =>
  page.waitForResponse((res) => res.request().method() === 'PATCH' && res.ok(), { timeout: 10000 })

/** Writes `title` in the empty note, and waits until it is stored. */
const write = async (page: Page, title: string) => {
  const saved = nextSave(page)
  await editor(page).click({ position: { x: 20, y: 20 } })
  await page.keyboard.type(title)
  await saved
  expect(await notesTitled(title)).toHaveLength(1)
}

const openFromSidebar = async (page: Page, title: string) => {
  await page.getByRole('button', { name: 'Show sidebar' }).hover()
  await page.locator('#sidebar').getByRole('link', { name: title }).click()
}

const notesTitled = async (title: string) => {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'notes',
    depth: 0,
    overrideAccess: true,
    where: { title: { equals: title } },
  })
  return docs
}

test.beforeAll(() => seedAccount(member))
test.afterAll(async () => {
  const payload = await getPayload({ config })
  await payload.delete({
    collection: 'notes',
    overrideAccess: true,
    where: { title: { like: RUN } },
  })
  await deleteAccount(member.username)
})

/** The hint drawn in the note's `line`th block (CSS), `none` when there is none. */
const hint = (page: Page, line: number) =>
  editor(page)
    .locator('.bn-block-content')
    .nth(line)
    .evaluate((block) => getComputedStyle(block, '::after').content)

test('an empty note says what Ink is for, until something is written', async ({ page }) => {
  await page.goto(BASE)
  await expect(editor(page)).toBeVisible()
  expect(await hint(page, 0)).toBe('"Write anything"')
  expect(await hint(page, 1)).toContain('a to-do list')
  await editor(page).click({ position: { x: 20, y: 20 } })
  await page.keyboard.type('H')
  await expect.poll(() => hint(page, 0)).not.toContain('Write anything')

  // A reader gets no invitation to write
  await page.keyboard.press('Backspace')
  await expect.poll(() => hint(page, 0)).toBe('"Write anything"')
  await editor(page).evaluate((element) => element.setAttribute('contenteditable', 'false'))
  expect(await hint(page, 0)).toBe('none')
})

test('a visitor writes on the page: one private guest note, and the address stays /', async ({
  page,
}) => {
  const title = `Landing ${RUN}`
  await page.goto(BASE)
  await write(page, title)
  await expect(page).toHaveURL(`${BASE}/`)
  await expect(note(page)).not.toContainText('Saved')
  const [stored] = await notesTitled(title)
  expect(stored).toMatchObject({ visibility: 'private' })
  expect(stored!.owner ?? null).toBeNull()

  // The sidebar lists it at once, and opens it at its own address
  await openFromSidebar(page, title)
  await expect(page).toHaveURL(`${BASE}/${stored!.id}`)
  await expect(editor(page)).toContainText(title)
})

test('a refresh right after a new title keeps the note, and the sidebar opens it', async ({
  page,
}) => {
  await page.goto(BASE)
  await write(page, `Early ${RUN}`)
  // The save of this change is still waiting when the page goes away
  await page.keyboard.type(' later')
  await page.reload()
  await expect(editor(page)).toContainText(`Early ${RUN} later`)
  await expect(page).toHaveURL(`${BASE}/`)

  await openFromSidebar(page, `Early ${RUN} later`)
  const [stored] = await notesTitled(`Early ${RUN} later`)
  await expect(page).toHaveURL(`${BASE}/${stored!.id}`)
  await expect(editor(page)).toContainText(`Early ${RUN} later`)
})

/** A long note's ads: only the right one stays on screen while it scrolls; narrower, one above the note. */
const expectAds = async (page: Page) => {
  const ads = page.getByRole('complementary', { name: 'Advertisement' })
  await page.setViewportSize({ height: 800, width: 1280 })
  await expect(ads).toHaveCount(2)
  // Again until the editor has loaded: the page is short before
  await expect
    .poll(() => page.evaluate(() => (window.scrollTo(0, 1000), window.scrollY)))
    .toBe(1000)
  await expect(ads.first()).not.toBeInViewport()
  await expect.poll(async () => (await ads.last().boundingBox())!.y).toBe(24)

  // Google allows no sticky ad on tablets and phones
  for (const width of [1024, 768, 390]) {
    await page.setViewportSize({ height: 800, width })
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(ads).toHaveCount(1)
    await expect(ads).toBeInViewport({ ratio: 1 })
    await page.evaluate(() => window.scrollTo(0, 1000))
    await expect(ads).not.toBeInViewport()
  }
}

test('ads: the same beside a note on the landing page and at its own address; none without a note', async ({
  page,
}) => {
  await page.goto(BASE)
  await write(page, `Long ${RUN}`)
  const saved = nextSave(page)
  for (let line = 0; line < 60; line++) await page.keyboard.press('Enter')
  await saved
  await expectAds(page)

  await page.setViewportSize({ height: 800, width: 1280 })
  const [stored] = await notesTitled(`Long ${RUN}`)
  await page.goto(`${BASE}/${stored!.id}`)
  await expect(page.getByRole('region', { name: 'Note', exact: true })).toBeVisible()
  await expectAds(page)

  // A browser without the note's secret: Google allows no ads on a page without content
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.getByText("This note doesn't exist or is private.")).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Advertisement' })).toHaveCount(0)
})

test('only a failed save says so, and Retry saves the note', async ({ page }) => {
  const title = `Offline ${RUN}`
  await page.goto(BASE)
  let fail = true
  await page.route('**/api/notes/*?depth=*', (route) =>
    route.request().method() === 'PATCH' && fail ? route.abort() : route.continue(),
  )
  await editor(page).click({ position: { x: 20, y: 20 } })
  await page.keyboard.type(title)
  await expect(note(page).getByRole('alert')).toContainText("Couldn't save your note.")
  await expect(note(page).getByRole('alert')).toBeInViewport()
  fail = false
  const saved = nextSave(page)
  await page.getByRole('button', { name: 'Retry' }).click()
  await saved
  await expect(note(page).getByRole('alert')).toHaveCount(0)
  expect(await notesTitled(title)).toHaveLength(1)
})

test('signing in from the landing page returns to it and moves the note into the account', async ({
  page,
}) => {
  const title = `Claimed ${RUN}`
  await page.goto(BASE)
  await write(page, title)

  // Without Google's secrets (as in tests) Sign in is the login page; both come back to `/`
  await page.locator('header').getByRole('link', { name: 'Sign in' }).click()
  await page.getByLabel('Username').fill(member.username)
  await page.getByLabel('Password').fill(member.password)
  await page.getByRole('button', { name: 'Log in' }).click()
  await page.waitForURL(`${BASE}/`)

  await expect(editor(page)).toContainText(title)
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
  await expect(page.getByText(member.username)).toHaveCount(0)
  const [stored] = await notesTitled(title)
  expect(stored).toMatchObject({ visibility: 'private' })
  expect(stored!.owner).toBeTruthy()
})

test('a note is shared from the landing page: read only first, then others write in it too', async ({
  browser,
  page,
}) => {
  const title = `Shared ${RUN}`
  await page.goto(BASE)
  await expect(editor(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Share' })).toHaveCount(0)
  await write(page, title)
  const [stored] = await notesTitled(title)
  const url = `${BASE}/${stored!.id}`

  const choose = async (name: string) => {
    const saved = nextSave(page)
    await page.getByRole('radio', { name }).click()
    await saved
    await expect(page.getByRole('radio', { name })).toBeEnabled()
  }
  await page.getByRole('button', { name: 'Share' }).click()
  await expect(page.getByRole('radio', { name: 'Private' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Public' })).toHaveCount(0)
  await expect(page.getByRole('radio', { name: 'Read only' })).toHaveCount(0)
  await choose('Link')
  // The note's own address, although this page is `/`
  await expect(page.getByRole('textbox', { name: 'Link' })).toHaveValue(url)
  await expect(page.getByRole('radio', { name: 'Read only' })).toBeChecked()

  const friend = await (await browser.newContext()).newPage()
  await friend.goto(url)
  await expect(editor(friend)).toContainText(title)
  await expect(editor(friend)).toHaveAttribute('contenteditable', 'false')

  await choose('Read and write')
  await page.keyboard.press('Escape')
  await friend.reload()
  await expect(editor(friend)).toHaveAttribute('contenteditable', 'true')
  const addLine = async (on: Page, text: string) => {
    await editor(on).click()
    await on.keyboard.press('ControlOrMeta+End')
    await on.keyboard.press('Enter')
    await on.keyboard.type(text)
  }
  const saved = nextSave(friend)
  await addLine(friend, 'From a friend')
  await saved
  // Someone who only writes in it does not decide who can see it
  await friend.getByRole('button', { name: 'Share' }).click()
  await expect(friend.getByRole('textbox', { name: 'Link' })).toHaveValue(url)
  await expect(friend.getByRole('radio')).toHaveCount(0)

  // The first page has not seen the friend's line: its next save does not replace it without asking
  await addLine(page, 'Too late')
  const dialog = page.getByRole('alertdialog', { name: 'This note has changed' })
  await expect(dialog).toBeVisible()
  // Still typing, or Escape: nothing is picked
  await page.keyboard.press('Space')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Load the latest version' }).click()
  await expect(editor(page)).toContainText('From a friend')
  await expect(editor(page)).not.toContainText('Too late')

  // Now the friend has not seen this page's line, and saves their own text over it
  const mine = nextSave(page)
  await addLine(page, 'From the owner')
  await mine
  await addLine(friend, 'Friend again')
  const saveMine = friend.getByRole('button', { name: 'Save my version' })
  await saveMine.click()
  await expect(saveMine).toBeHidden()
  await page.reload()
  await expect(editor(page)).toContainText('Friend again')
  await expect(editor(page)).not.toContainText('From the owner')

  // Sharing again after Private starts at Read only
  await page.getByRole('button', { name: 'Share' }).click()
  await expect(page.getByRole('radio', { name: 'Read and write' })).toBeChecked()
  await choose('Private')
  await choose('Link')
  await expect(page.getByRole('radio', { name: 'Read only' })).toBeChecked()
  await friend.context().close()
})

test('under the note: what Ink does, questions, and links to About, Privacy and Terms', async ({
  page,
}) => {
  await page.goto(BASE)
  await expect(editor(page)).toBeVisible()
  const features = page.getByRole('heading', { name: 'What you can do with Ink' })
  // The first screen stays the note's
  await expect(features).not.toBeInViewport()
  await expect(page.getByRole('heading', { name: 'Do I need an account?' })).toBeVisible()

  for (const [link, title] of [
    ['About', 'About Ink'],
    ['Privacy', 'Privacy'],
    ['Terms', 'Terms'],
  ] as const) {
    await page.goto(BASE)
    await page
      .getByRole('navigation', { name: 'About Ink' })
      .getByRole('link', { name: link, exact: true })
      .click()
    await expect(page).toHaveURL(`${BASE}/${link.toLowerCase()}`)
    await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible()
  }
})
