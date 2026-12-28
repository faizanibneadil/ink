import { expect, type Page, test } from '@playwright/test'
import { getPayload } from 'payload'

import { UNSAVED_NOTES_STORAGE_PREFIX } from '../../src/constants.js'
import config from '../../src/payload.config.js'
import { deleteAccount, seedAccount, type TestAccount } from '../helpers/loginAs'
import { createNoteSeeder } from '../helpers/seedNotes'

/* Text written after the login has ended: kept in the browser, and saved once the same user logs in again. */

const BASE = 'http://localhost:3000'
const RUN = Date.now().toString(36)
const account = (name: string): TestAccount => ({
  password: 'e2e-pass-1234',
  role: 'user',
  username: `e2e-ended-${name}-${RUN}`,
})
const writer = account('writer')
const other = account('other')
const seed = createNoteSeeder()
let writerId: number

test.beforeAll(async () => {
  // Never the first user of an empty database, who becomes an admin
  await seedAccount(account('first'))
  writerId = (await seedAccount(writer)).id
  await seedAccount(other)
})
test.afterAll(async () => {
  await seed.cleanup()
  for (const { username } of [writer, other, account('first')]) await deleteAccount(username)
})

const editor = (page: Page) => page.locator('.bn-editor')
const alert = (page: Page, text: string) => page.getByRole('alert').filter({ hasText: text })
const kept = (page: Page) =>
  page.evaluate(
    (prefix) => Object.keys(localStorage).filter((key) => key.startsWith(prefix)),
    UNSAVED_NOTES_STORAGE_PREFIX,
  )

const login = async (page: Page, { password, username }: TestAccount) => {
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Log in' }).click()
}

/** The writer's private note, open while logged in. */
const openNote = async (page: Page, title: string) => {
  const content = [{ content: [{ styles: {}, text: title, type: 'text' }], type: 'paragraph' }]
  const { id } = await seed.note(title, { content, owner: writerId, visibility: 'private' })
  await page.goto(`${BASE}/login?next=/${id}`)
  await login(page, writer)
  await page.waitForURL(`${BASE}/${id}`)
  await expect(editor(page)).toContainText(title)
  return id
}

const type = async (page: Page, text: string) => {
  await editor(page).getByRole('paragraph').first().click()
  await page.keyboard.press('End')
  await page.keyboard.type(text)
}

/** The login ends, and more is written. */
const writeSignedOut = async (page: Page, text: string) => {
  await page.context().clearCookies()
  await type(page, text)
  await expect(alert(page, 'Your text is kept in this browser')).toBeVisible({ timeout: 10000 })
}

const stored = async (id: string) => {
  const payload = await getPayload({ config })
  const note = await payload.findByID({ collection: 'notes', depth: 0, id, overrideAccess: true })
  return JSON.stringify(note.content)
}

test('the text is kept, not given to another user, and saved when its writer signs in', async ({ page }) => {
  const id = await openNote(page, `Mine ${RUN}`)
  await writeSignedOut(page, ' and more')
  expect(await kept(page)).toHaveLength(1)

  // Reload, still signed out
  await page.reload()
  await expect(page.getByText('what you wrote is kept in this browser')).toBeVisible()

  // Another user logs in here, sees nothing of it, and logs out
  await page.goto(`${BASE}/login?next=/${id}`)
  await login(page, other)
  await page.waitForURL(`${BASE}/${id}`)
  await expect(page.getByText("This note doesn't exist or is private.")).toBeVisible()
  expect(await kept(page)).toHaveLength(1)
  expect(await stored(id)).not.toContain('and more')
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page.locator('header').getByRole('link', { name: 'Sign in' })).toBeVisible()

  // The writer: saved without asking
  await page.goto(`${BASE}/login?next=/${id}`)
  await login(page, writer)
  await page.waitForURL(`${BASE}/${id}`)
  await expect(editor(page)).toContainText(`Mine ${RUN} and more`)
  await expect(page.getByRole('alert').filter({ hasText: /./ })).toHaveCount(0)
  expect(await kept(page)).toEqual([])
  expect(await stored(id)).toContain('and more')
})

test('a note changed since is not replaced: its writer picks which text stays', async ({ page }) => {
  const id = await openNote(page, `Two ${RUN}`)
  await writeSignedOut(page, ' from here')

  // Meanwhile, on the writer's other device
  const { token } = (await (
    await page.request.post(`${BASE}/api/users/login`, { data: writer })
  ).json()) as { token: string }
  await page.context().clearCookies()
  const text = [{ content: [{ styles: {}, text: 'From the phone', type: 'text' }], type: 'paragraph' }]
  const saved = await page.request.patch(`${BASE}/api/notes/${id}`, {
    data: { content: text, title: 'From the phone' },
    headers: { Authorization: `JWT ${token}` },
  })
  expect(saved.ok()).toBe(true)

  await page.getByRole('link', { name: 'Sign in to save it' }).click()
  await login(page, writer)
  await page.waitForURL(`${BASE}/${id}`)
  const changed = page.getByRole('alertdialog', { name: 'This note has changed' })
  await expect(changed).toBeVisible()
  const [latest] = await Promise.all([
    page.context().waitForEvent('page'),
    changed.getByRole('link', { name: 'See the latest version' }).click(),
  ])
  await expect(editor(latest)).toContainText('From the phone')
  await latest.close()
  await expect(editor(page)).toContainText('from here')
  expect(await stored(id)).toContain('From the phone')

  const replaced = page.waitForResponse((res) => res.request().method() === 'PATCH' && res.ok())
  await page.getByRole('button', { name: 'Save my version' }).click()
  await replaced
  await expect(changed).toHaveCount(0)
  expect(await kept(page)).toEqual([])
  expect(await stored(id)).toContain('from here')
})

test('logging out saves the last words first, and says so when it fails', async ({ page }) => {
  const id = await openNote(page, `Last ${RUN}`)
  await page.route('**/api/users/logout', (route) => route.abort())
  await type(page, ' words')
  await page.getByRole('button', { name: 'Log out' }).click()
  const retry = page.getByRole('button', { name: "Couldn't log out" })
  await expect(retry).toBeVisible()
  expect(await stored(id)).toContain('words')

  await page.unroute('**/api/users/logout')
  await retry.click()
  await expect(page.locator('header').getByRole('link', { name: 'Sign in' })).toBeVisible()
  expect(await kept(page)).toEqual([])
})
