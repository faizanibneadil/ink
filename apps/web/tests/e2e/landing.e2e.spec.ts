import { expect, type Page, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { deleteAccount, seedAccount, type TestAccount } from '../helpers/loginAs'

/*
 * The landing page's note (src/components/Frontend/Landing/LandingNote.tsx): an empty note ready to write in, saved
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

test('a visitor writes on the page: one private guest note, and the address stays /', async ({
  page,
}) => {
  const title = `Landing ${RUN}`
  await page.goto(BASE)
  await expect(page.getByRole('button', { name: 'New note' })).toHaveCount(0)
  await write(page, title)
  await expect(page).toHaveURL(`${BASE}/`)
  await expect(note(page)).not.toContainText('Saved')
  const [stored] = await notesTitled(title)
  expect(stored).toMatchObject({ visibility: 'private' })
  expect(stored!.owner ?? null).toBeNull()

  // New note: an empty one, with the cursor in it; the first stays in the visitor's notes
  await page.getByRole('button', { name: 'New note' }).click()
  await expect(editor(page)).toBeFocused()
  await expect(editor(page)).not.toContainText(title)
  await page.getByRole('link', { name: 'Your notes' }).click()
  await expect(editor(page)).toContainText(title)
})

test('Take a note at the end of the page puts the cursor in the note', async ({ page }) => {
  await page.goto(BASE)
  await expect(editor(page)).toBeVisible()
  await page.getByRole('button', { name: 'Take a note' }).click()
  await expect(editor(page)).toBeFocused()
  await expect(editor(page)).toBeInViewport()
})

test('a refresh right after a new title keeps the note, and Your notes opens it', async ({
  page,
}) => {
  await page.goto(BASE)
  await write(page, `Early ${RUN}`)
  // The save of this change is still waiting when the page goes away
  await page.keyboard.type(' later')
  await page.reload()
  await expect(editor(page)).toContainText(`Early ${RUN} later`)
  await expect(page).toHaveURL(`${BASE}/`)

  await page.getByRole('link', { name: 'Your notes' }).click()
  await expect(page).toHaveURL(new RegExp(`/early-${RUN}-later$`))
  await expect(editor(page)).toContainText(`Early ${RUN} later`)
})

test('only a failed save says so, and Retry saves the note', async ({ page }) => {
  const title = `Offline ${RUN}`
  await page.goto(BASE)
  let fail = true
  await page.route('**/api/notes/*?depth=0', (route) =>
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
