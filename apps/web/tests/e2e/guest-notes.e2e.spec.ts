import { type BrowserContext, expect, type Page, test } from '@playwright/test'
import { getPayload } from 'payload'

import { GUEST_NOTES_STORAGE_KEY, OLD_GUEST_NOTES_STORAGE_KEY } from '../../src/constants.js'
import config from '../../src/payload.config.js'
import { deleteAccount, seedAccount, type TestAccount } from '../helpers/loginAs'
import { createNoteSeeder } from '../helpers/seedNotes'

/*
 * Guest notes on the website: a visitor who is not logged in writes a note, keeps it across reloads, then logs in on
 * /login and finds it in their account (src/components/Frontend/NotePage.tsx, src/utilities/notes-api.ts).
 */

const BASE = 'http://localhost:3000'
const RUN = Date.now().toString(36)
const member: TestAccount = {
  password: 'e2e-pass-1234',
  role: 'user',
  username: `e2e-guest-${RUN}`,
}
const other: TestAccount = { password: 'e2e-pass-1234', role: 'user', username: `e2e-other-${RUN}` }

const noteIds: string[] = []
const seed = createNoteSeeder()
/** The address of a note of `other`, shared by link: a page with a note that is not the visitor's. */
let sharedUrl: string

test.afterAll(async () => {
  await seed.cleanup()
  const payload = await getPayload({ config })
  for (const id of noteIds) {
    await payload.delete({ collection: 'notes', id, overrideAccess: true }).catch(() => {})
  }
  await deleteAccount(member.username)
  await deleteAccount(other.username)
})

const editor = (page: Page) => page.locator('.bn-editor')

/** A note's address: `/<id>`, 11 letters and numbers. */
const isNotePath = (url: URL) => /^\/[0-9A-Za-z]{11}$/.test(url.pathname)

/** Opens the sidebar and clicks New; resolves to the new note's id once its page is open. */
const newNote = async (page: Page) => {
  await page.getByRole('button', { name: 'Show sidebar' }).hover()
  const before = page.url()
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await page.waitForURL((url) => url.href !== before && isNotePath(url))
  const id = new URL(page.url()).pathname.slice(1)
  noteIds.push(id)
  await expect(editor(page)).toBeVisible()
  return id
}

/** The next save that succeeds: the page itself says nothing about saving. */
const nextSave = (page: Page) =>
  page.waitForResponse((res) => res.request().method() === 'PATCH' && res.ok(), { timeout: 10000 })

/** Types into the (empty) note and waits for the save. */
const write = async (page: Page, lines: string[]) => {
  const saved = nextSave(page)
  await editor(page).click({ position: { x: 20, y: 20 } })
  for (const [index, line] of lines.entries()) {
    if (index) await page.keyboard.press('Enter')
    await page.keyboard.type(line)
  }
  await saved
}

const login = async (page: Page, account: TestAccount) => {
  await page.getByLabel('Username').fill(account.username)
  await page.getByLabel('Password').fill(account.password)
  await page.getByRole('button', { name: 'Log in' }).click()
}

const guestNotes = (page: Page) =>
  page.evaluate((key) => localStorage.getItem(key), GUEST_NOTES_STORAGE_KEY)

test.describe('Guest notes', () => {
  test.beforeAll(async () => {
    await seedAccount(member)
    const { id } = await seedAccount(other)
    sharedUrl = `${BASE}/${(await seed.note(`Shared ${RUN}`, { owner: id })).id}`
  })

  test('a guest writes a note, reloads, and keeps it after logging in', async ({
    browser,
    page,
  }) => {
    await page.goto(sharedUrl)
    const id = await newNote(page)

    await write(page, ['Shopping list', 'Milk and bread'])

    // The note's address is its id, whatever its title; the secret is only in this browser, never in the URL
    const path = `/${id}`
    await expect(page).toHaveURL(`${BASE}${path}`)
    const stored = JSON.parse((await guestNotes(page)) ?? '[]')
    expect(stored).toEqual([
      expect.objectContaining({ id, title: 'Shopping list' }),
    ])
    expect(stored[0].secret).toMatch(/^[0-9a-f]{40}$/)

    // Reload: the note loads again
    await page.reload()
    await expect(editor(page)).toContainText('Milk and bread')

    // The sidebar lists it, highlighted
    await page.getByRole('button', { name: 'Show sidebar' }).hover()
    await expect(page.getByRole('link', { name: 'Shopping list' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    // Another browser, without the secret, cannot open it
    const stranger: BrowserContext = await browser.newContext()
    const strangerPage = await stranger.newPage()
    await strangerPage.goto(`${BASE}${path}`)
    await expect(strangerPage.getByText("This note doesn't exist or is private.")).toBeVisible()

    // Shared by its link, with no login: the other browser reads it, and cannot write in it
    await page.getByRole('button', { name: 'Share' }).click()
    await expect(page.getByRole('radio', { name: 'Private' })).toBeChecked()
    await page.getByRole('radio', { name: 'Link' }).click()
    await expect(page.getByRole('textbox', { name: 'Link' })).toHaveValue(`${BASE}${path}`)
    await expect(page.getByRole('button', { name: 'Copy link' })).toBeEnabled()
    await page.keyboard.press('Escape')
    await strangerPage.reload()
    await expect(editor(strangerPage)).toContainText('Milk and bread')
    await expect(editor(strangerPage)).toHaveAttribute('contenteditable', 'false')

    // Sign in from the header: the note is claimed into the account
    await page.locator('header').getByRole('link', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(`${BASE}/login?next=${encodeURIComponent(path)}`)
    await login(page, member)
    await page.waitForURL(`${BASE}${path}`)
    await expect(editor(page)).toContainText('Milk and bread')
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
    expect(await guestNotes(page)).toBeNull()

    // The shared link still works after the claim
    await strangerPage.reload()
    await expect(editor(strangerPage)).toContainText('Milk and bread')
    await stranger.close()

    await page.getByRole('button', { name: 'Show sidebar' }).hover()
    await expect(page.getByRole('link', { name: 'Shopping list' })).toBeVisible()

    const payload = await getPayload({ config })
    const note = await payload.findByID({ collection: 'notes', depth: 0, id, overrideAccess: true })
    expect(note.owner).toBe((await userId(member.username)) as number)
  })

  test('a logged-in user writes their own note; others read it without saving', async ({
    browser,
    page,
  }) => {
    await page.goto(`${BASE}/login`)
    await login(page, member)
    await page.waitForURL(`${BASE}/`)

    await page.goto(sharedUrl)
    const path = `/${await newNote(page)}`
    await write(page, ['Member note', 'Only mine'])
    expect(await guestNotes(page)).toBeNull()
    await page.reload()
    await expect(editor(page)).toContainText('Only mine')

    // Private until its owner shares it: a stranger gets nothing, then the note at its link
    const strangerContext = await browser.newContext()
    const strangerPage = await strangerContext.newPage()
    await strangerPage.goto(`${BASE}${path}`)
    await expect(strangerPage.getByText("This note doesn't exist or is private.")).toBeVisible()
    await page.getByRole('button', { name: 'Share' }).click()
    await expect(page.getByRole('radio', { name: 'Private' })).toBeChecked()
    await page.getByRole('radio', { name: 'Link' }).click()
    await expect(page.getByRole('textbox', { name: 'Link' })).toHaveValue(`${BASE}${path}`)
    await expect(page.getByRole('button', { name: 'Copy link' })).toBeEnabled()
    await strangerPage.reload()
    await expect(editor(strangerPage)).toContainText('Only mine')
    await strangerContext.close()

    // Another user: read-only, no save request
    const otherContext = await browser.newContext()
    const otherPage = await otherContext.newPage()
    await otherPage.goto(`${BASE}/login?next=${path}`)
    await login(otherPage, other)
    await otherPage.waitForURL(`${BASE}${path}`)
    await expect(editor(otherPage)).toContainText('Only mine')
    await expect(editor(otherPage)).toHaveAttribute('contenteditable', 'false')
    const patches: string[] = []
    otherPage.on(
      'request',
      (request) => request.method() === 'PATCH' && patches.push(request.url()),
    )
    await editor(otherPage).click()
    await otherPage.keyboard.type('nope')
    await otherPage.waitForTimeout(1500)
    expect(patches).toEqual([])
    await otherContext.close()
  })

  test('a failed save keeps the text and Retry saves it', async ({ page }) => {
    await page.goto(sharedUrl)
    const id = await newNote(page)

    let fail = true
    await page.route(`**/api/notes/${id}?depth=0*`, (route) =>
      route.request().method() === 'PATCH' && fail ? route.abort() : route.continue(),
    )
    await editor(page).click()
    await page.keyboard.type('Keep me')
    await expect(page.getByRole('alert').filter({ hasText: "Couldn't save" })).toBeVisible({
      timeout: 10000,
    })
    await expect(editor(page)).toContainText('Keep me')

    fail = false
    const saved = nextSave(page)
    await page.getByRole('button', { name: 'Retry' }).click()
    await saved
    await page.reload()
    await expect(editor(page)).toContainText('Keep me')
  })

  test('from before short ids: an old link and a guest note this browser stored still open', async ({
    page,
  }) => {
    const secret = Date.now().toString(16).padStart(40, '0')
    const { id } = await seed.note(`Old guest note ${RUN}`, {
      content: [{ content: `Old guest note ${RUN}`, type: 'heading' }],
      secret,
      slug: `old-guest-${RUN}`,
      visibility: 'private',
    })
    const old = [{ createdAt: '2026-12-20T00:00:00.000Z', id: 12, secret, slug: `old-guest-${RUN}`, title: 'Old' }]
    await page.goto(BASE)
    await page.evaluate(([key, notes]) => localStorage.setItem(key!, notes!), [
      OLD_GUEST_NOTES_STORAGE_KEY,
      JSON.stringify(old),
    ])
    await page.goto(`${BASE}/old-guest-${RUN}`)
    await expect(page).toHaveURL(`${BASE}/${id}`)
    await expect(editor(page)).toContainText(`Old guest note ${RUN}`)
    await expect(editor(page)).toHaveAttribute('contenteditable', 'true')
    expect(JSON.parse((await guestNotes(page)) ?? '[]')).toEqual([expect.objectContaining({ id, secret })])
    expect(await page.evaluate((key) => localStorage.getItem(key), OLD_GUEST_NOTES_STORAGE_KEY)).toBeNull()
  })

  test('a sync that fails at login keeps the note in this browser, and the next page load syncs it', async ({
    page,
  }) => {
    await page.goto(sharedUrl)
    const id = await newNote(page)
    await write(page, ['Sync me later'])

    await page.route('**/api/notes/claim', (route) => route.abort())
    await page.locator('header').getByRole('link', { name: 'Sign in' }).click()
    await login(page, member)
    await page.waitForURL(`${BASE}/${id}`)
    await expect(editor(page)).toContainText('Sync me later')
    expect(JSON.parse((await guestNotes(page)) ?? '[]')).toEqual([expect.objectContaining({ id })])

    await page.unroute('**/api/notes/claim')
    await page.reload()
    await expect(editor(page)).toContainText('Sync me later')
    expect(await guestNotes(page)).toBeNull()
    await page.getByRole('button', { name: 'Show sidebar' }).hover()
    await expect(page.getByRole('link', { name: 'Sync me later' })).toBeVisible()
  })

  test('a note that does not exist is a 404', async ({ page }) => {
    expect((await page.goto(`${BASE}/no-such-note-${RUN}`))?.status()).toBe(404)
    expect((await page.goto(`${BASE}/AAAAAAAAAAA`))?.status()).toBe(404)
  })

  for (const who of ['guest', 'user'] as const) {
    test(`a ${who} deletes notes from the sidebar: gone from the server, and their page is a 404`, async ({
      page,
    }) => {
      if (who === 'user') {
        await page.goto(`${BASE}/login`)
        await login(page, member)
        await page.waitForURL(`${BASE}/`)
      }
      const remove = async (title: string) => {
        await page.getByRole('button', { name: 'Show sidebar' }).hover()
        const row = page.locator('#sidebar-notes li', { hasText: title })
        await row.hover()
        const answer = page.waitForResponse((res) => res.request().method() === 'DELETE')
        await row.getByRole('button', { name: `Delete ${title}` }).click()
        expect((await answer).status()).toBe(200)
        await expect(row).toHaveCount(0)
        await page.mouse.move(900, 700)
      }
      await page.goto(sharedUrl)
      const first = await newNote(page)
      await write(page, [`First ${who} ${RUN}`])
      await page.mouse.move(900, 700)
      const second = await newNote(page)
      await write(page, [`Second ${who} ${RUN}`])

      // Not the open one: the open note stays
      await remove(`First ${who} ${RUN}`)
      await expect(editor(page)).toContainText(`Second ${who} ${RUN}`)
      await page.goBack()
      await expect(page.getByRole('heading', { name: '404' })).toBeVisible()
      await page.goForward()
      await expect(editor(page)).toContainText(`Second ${who} ${RUN}`)

      // The open one
      await remove(`Second ${who} ${RUN}`)
      await expect(page.getByRole('heading', { name: '404' })).toBeVisible()
      if (who === 'guest') expect(await guestNotes(page)).toBeNull()

      for (const id of [first, second]) {
        expect((await page.goto(`${BASE}/${id}`))?.status()).toBe(404)
        await expect(page.getByRole('heading', { name: '404' })).toBeVisible()
      }
    })
  }

  test('deleting the note open on the landing page leaves an empty one; a failed delete keeps it', async ({
    page,
  }) => {
    const title = `On landing ${RUN}`
    await page.goto(BASE)
    await write(page, [title])
    await page.getByRole('button', { name: 'Show sidebar' }).hover()
    const button = page.getByRole('button', { name: `Delete ${title}` })
    await page.route('**/api/notes/*', (route) =>
      route.request().method() === 'DELETE' ? route.abort() : route.fallback(),
    )
    await button.click()
    await expect(page.getByRole('alert').filter({ hasText: "Couldn't delete" })).toBeVisible()
    await expect(editor(page)).toContainText(title)

    await page.unroute('**/api/notes/*')
    // A slow delete shows that it is working, also when the mouse has left the note
    let answer = () => {}
    const held = new Promise<void>((resolve) => (answer = resolve))
    await page.route('**/api/notes/*', async (route) => {
      if (route.request().method() === 'DELETE') await held
      await route.fallback()
    })
    await button.click()
    const working = page.getByRole('button', { name: `Deleting ${title}` })
    await page.getByRole('link', { name: 'Folders' }).hover()
    await expect(working).toBeDisabled()
    await expect(working).toHaveCSS('opacity', '1')
    answer()
    await expect(working).toHaveCount(0)
    await expect(editor(page)).not.toContainText(title)
    expect(new URL(page.url()).pathname).toBe('/')

    // What is written next is a new note
    await page.mouse.move(900, 700)
    await write(page, [`After ${RUN}`])
    expect(await guestNotes(page)).toContain(`After ${RUN}`)
  })

  test('/login only follows a path on this site', async ({ page }) => {
    await page.goto(`${BASE}/login?next=//example.com`)
    await login(page, other)
    await page.waitForURL(`${BASE}/`)
  })
})

const userId = async (username: string) => {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'users',
    overrideAccess: true,
    where: { username: { equals: username } },
  })
  return docs[0]?.id
}
