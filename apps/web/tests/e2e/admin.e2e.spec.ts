import { expect, type Page, test } from '@playwright/test'

import { login } from '../helpers/login'
import { deleteAccount, loginAs, seedAccount, type TestAccount } from '../helpers/loginAs'
import { createNoteSeeder } from '../helpers/seedNotes'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

/*
 * Payload admin (`routes.admin: '/payload'`, src/app/(payload)). Admins only (`access.admin` in
 * src/collections/Users.ts). Users log in with their username (email login is off).
 */

const BASE = 'http://localhost:3000'
const ADMIN = `${BASE}/payload`
const member: TestAccount = {
  password: 'e2e-pass-1234',
  role: 'user',
  username: `e2e-admin-member-${Date.now().toString(36)}`,
}

test.describe('Admin Panel', () => {
  let page: Page

  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    await seedTestUser()
    await seedAccount(member)

    const context = await browser.newContext()
    page = await context.newPage()

    await login({ page, user: testUser })
  })

  test.afterAll(async () => {
    await page.context().close()
    await cleanupTestUser()
    await deleteAccount(member.username)
  })

  test('can navigate to dashboard', async () => {
    await page.goto(ADMIN)
    await expect(page).toHaveURL(ADMIN)
    await expect(page.locator('.dashboard')).toBeVisible()
    await expect(page.locator('.step-nav__first').first()).toBeVisible()
  })

  test('should load Payload admin styles and fonts', async () => {
    await page.goto(ADMIN)

    const payloadFontFamily = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--text-body-family').trim(),
    )
    expect(payloadFontFamily).not.toBe('')

    // Payload loads Inter / Roboto Mono with `next/font/google`, which sets these variables.
    const nextFontFamily = await page.evaluate(() =>
      getComputedStyle(document.body).getPropertyValue('--font-family-sans').trim(),
    )
    expect(nextFontFamily).not.toBe('')
  })

  test('can navigate to list views (users, notes)', async () => {
    await page.goto(`${ADMIN}/collections/users`)
    await expect(page).toHaveURL(`${ADMIN}/collections/users`)
    await expect(page.locator('h1', { hasText: 'Users' }).first()).toBeVisible()

    await page.goto(`${ADMIN}/collections/notes`)
    await expect(page).toHaveURL(`${ADMIN}/collections/notes`)
    await expect(page.locator('h1', { hasText: 'Notes' }).first()).toBeVisible()
  })

  test('can navigate to edit view: users have a username, not an email login', async () => {
    await page.goto(`${ADMIN}/collections/users/create`)
    await expect(page).toHaveURL(/\/collections\/users\/[a-zA-Z0-9-_]+/)
    await expect(page.locator('input[name="username"]')).toBeVisible()
  })

  test('a note opens in the note editor, and Save keeps what was changed in it', async () => {
    const seeder = createNoteSeeder()
    try {
      const note = await seeder.note('Admin note', {
        content: [
          { content: 'Admin note', props: { level: 1 }, type: 'heading' },
          { content: 'First line', type: 'paragraph' },
        ],
      })
      await page.goto(`${ADMIN}/collections/notes/${note.id}`)
      const editor = page.getByTestId('note-field').locator('.bn-editor')
      await expect(editor.locator('h1')).toHaveText('Admin note')
      await expect(editor).toContainText('First line')
      // The title is the text's first line, so it is not in the form
      await expect(page.locator('#field-title')).toBeHidden()

      await editor.getByText('Admin note').click()
      await page.keyboard.press('End')
      await page.keyboard.type(' renamed')
      await editor.getByText('First line').click()
      await page.keyboard.press('End')
      await page.keyboard.type(' changed')
      const saved = page.waitForResponse(
        (response) => response.request().method() === 'PATCH' && response.url().includes(note.id),
      )
      await page.locator('#action-save').click()
      expect((await saved).ok()).toBe(true)

      await page.reload()
      await expect(editor).toContainText('First line changed')
      await expect(page.locator('h1', { hasText: 'Admin note renamed' }).first()).toBeVisible()
      await page.goto(`${ADMIN}/collections/notes`)
      await expect(page.locator('.cell-title', { hasText: 'Admin note renamed' })).toBeVisible()
    } finally {
      await seeder.cleanup()
    }
  })

  test('account page shows the logged-in username', async () => {
    await page.goto(`${ADMIN}/account`)
    await expect(page.locator('input[name="username"]')).toHaveValue(testUser.username)
  })

  test('the website (`/`) is separate from the admin', async () => {
    await page.goto(BASE)
    await expect(page.locator('.bn-editor')).toBeVisible()
    await expect(page.locator('.dashboard')).toHaveCount(0)
  })

  test('logout ends the session: the admin pages ask for a login again', async () => {
    await page.goto(`${ADMIN}/logout`)
    await expect(page).not.toHaveURL(/\/logout/, { timeout: 30000 })
    await page.goto(`${ADMIN}/collections/users`)
    await expect(page).toHaveURL(/\/login/)
  })
})

test.describe('Admin login and access', () => {
  test('the login form asks for a username, not an email', async ({ page }) => {
    await page.goto(`${ADMIN}/login`)
    await expect(page.locator('#field-username')).toBeVisible()
    await expect(page.locator('#field-email')).toHaveCount(0)
  })

  test('logging in with an email address does not work (username only)', async ({ page }) => {
    const email = `${testUser.username}@example.com`
    await seedTestUser({ email })
    await page.goto(`${ADMIN}/login`)
    await page.fill('#field-username', email)
    await page.fill('#field-password', testUser.password)
    await page.click('button[type="submit"]')
    await expect(page.locator('.toast-error, [data-sonner-toast][data-type="error"]').first()).toBeVisible({ timeout: 20000 })
    await expect(page).toHaveURL(/\/login/)
    // The same account logs in with its username
    await login({ page, user: testUser })
    await cleanupTestUser()
  })

  test('a wrong password is refused and stays on the login page', async ({ page }) => {
    await seedTestUser()
    await page.goto(`${ADMIN}/login`)
    await page.fill('#field-username', testUser.username)
    await page.fill('#field-password', 'wrong-password')
    await page.click('button[type="submit"]')
    await expect(page.locator('.toast-error, [data-sonner-toast][data-type="error"]').first()).toBeVisible({ timeout: 20000 })
    await expect(page).toHaveURL(/\/login/)
    await cleanupTestUser()
  })

  test('a guest opening an admin page is sent to the login', async ({ page }) => {
    await page.goto(`${ADMIN}/collections/users`)
    await expect(page).toHaveURL(/\/login/)
  })

  test('a logged-in member (user role) never gets the admin: unauthorized', async ({ page }) => {
    await seedAccount(member)
    await loginAs(page, member)
    for (const path of ['/collections/users', '/collections/notes', '']) {
      await page.goto(`${ADMIN}${path}`)
      await expect(page).toHaveURL(new RegExp(`^${ADMIN}/unauthorized`))
      await expect(page.locator('.dashboard')).toHaveCount(0)
      await expect(page.locator('.collection-list')).toHaveCount(0)
    }
    await deleteAccount(member.username)
  })
})
