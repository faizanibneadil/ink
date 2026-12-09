import { type BrowserContext, expect, type Page, test } from '@playwright/test'
import { getPayload } from 'payload'

import { GUEST_NOTES_STORAGE_KEY } from '../../src/constants.js'
import config from '../../src/payload.config.js'
import { deleteAccount, seedAccount, type TestAccount } from '../helpers/loginAs'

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

const noteIds: number[] = []

test.afterAll(async () => {
  const payload = await getPayload({ config })
  for (const id of noteIds) {
    await payload.delete({ collection: 'notes', id, overrideAccess: true }).catch(() => {})
  }
  await deleteAccount(member.username)
  await deleteAccount(other.username)
})

const editor = (page: Page) => page.locator('.bn-editor')

/** Opens the sidebar and clicks New; resolves to the new note's id once its page is open. */
const newNote = async (page: Page) => {
  await page.getByRole('button', { name: 'Show sidebar' }).click()
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await page.waitForURL(/\/n\/\d+$/)
  const id = Number(new URL(page.url()).pathname.split('/').pop())
  noteIds.push(id)
  await expect(editor(page)).toBeVisible()
  return id
}

/** Types into the (empty) note and waits for the save. */
const write = async (page: Page, lines: string[]) => {
  await editor(page).click()
  for (const [index, line] of lines.entries()) {
    if (index) await page.keyboard.press('Enter')
    await page.keyboard.type(line)
  }
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible({
    timeout: 10000,
  })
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
    await seedAccount(other)
  })

  test('a guest writes a note, reloads, and keeps it after logging in', async ({
    browser,
    page,
  }) => {
    await page.goto(BASE)
    const id = await newNote(page)

    await write(page, ['Shopping list', 'Milk and bread'])
    await expect(page.locator('header')).toContainText('Shopping list')

    // The secret is only in this browser, never in the URL
    expect(page.url()).toBe(`${BASE}/n/${id}`)
    const stored = JSON.parse((await guestNotes(page)) ?? '[]')
    expect(stored).toEqual([expect.objectContaining({ id, title: 'Shopping list' })])
    expect(stored[0].secret).toMatch(/^[0-9a-f]{40}$/)

    // Reload: the note loads again, with the guest notice
    await page.reload()
    await expect(editor(page)).toContainText('Milk and bread')
    await expect(page.getByText('This note is saved in this browser only.')).toBeVisible()

    // The sidebar lists it, highlighted
    await page.getByRole('button', { name: 'Show sidebar' }).click()
    await expect(page.getByRole('link', { name: 'Shopping list' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    // Share shows Private, locked
    await page.getByRole('button', { name: 'Share' }).click()
    await expect(page.getByText('Log in to share this note.')).toBeVisible()
    await page.keyboard.press('Escape')

    // Another browser, without the secret, cannot open it
    const stranger: BrowserContext = await browser.newContext()
    const strangerPage = await stranger.newPage()
    await strangerPage.goto(`${BASE}/n/${id}`)
    await expect(strangerPage.getByText("This note doesn't exist or is private.")).toBeVisible()
    await stranger.close()

    // Log in from the notice: the note is claimed into the account
    await page.getByRole('link', { name: 'Log in', exact: true }).click()
    await expect(page).toHaveURL(`${BASE}/login?next=${encodeURIComponent(`/n/${id}`)}`)
    await login(page, member)
    await page.waitForURL(`${BASE}/n/${id}`)
    await expect(editor(page)).toContainText('Milk and bread')
    await expect(page.getByText('This note is saved in this browser only.')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
    expect(await guestNotes(page)).toBeNull()

    await page.getByRole('button', { name: 'Show sidebar' }).click()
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

    const id = await newNote(page)
    await write(page, ['Member note', 'Only mine'])
    expect(await guestNotes(page)).toBeNull()
    await page.reload()
    await expect(editor(page)).toContainText('Only mine')

    // Another user: read-only, no save request
    const otherContext = await browser.newContext()
    const otherPage = await otherContext.newPage()
    await otherPage.goto(`${BASE}/login?next=/n/${id}`)
    await login(otherPage, other)
    await otherPage.waitForURL(`${BASE}/n/${id}`)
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
    await page.goto(BASE)
    const id = await newNote(page)

    let fail = true
    await page.route(`**/api/notes/${id}?depth=0`, (route) =>
      route.request().method() === 'PATCH' && fail ? route.abort() : route.continue(),
    )
    await editor(page).click()
    await page.keyboard.type('Keep me')
    await expect(page.getByRole('status').filter({ hasText: "Couldn't save" })).toBeVisible({
      timeout: 10000,
    })
    await expect(editor(page)).toContainText('Keep me')

    fail = false
    await page.getByRole('button', { name: 'Retry' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
    await page.reload()
    await expect(editor(page)).toContainText('Keep me')
  })

  test('a note id that does not exist', async ({ page }) => {
    await page.goto(`${BASE}/n/999999999`)
    await expect(page.getByText("This note doesn't exist or is private.")).toBeVisible()
    await page.goto(`${BASE}/n/not-a-note`)
    await expect(page.getByText("This note doesn't exist or is private.")).toBeVisible()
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
