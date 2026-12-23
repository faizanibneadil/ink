import { expect, test } from '@playwright/test'

import { deleteAccount, loginAs, seedAccount, type TestAccount } from '../helpers/loginAs'
import { createNoteSeeder } from '../helpers/seedNotes'

/*
 * The website (src/app/(frontend)): its own root layout, separate from the Payload admin (src/app/(payload), at
 * `/payload`). The landing page is at `/` (its note: landing.e2e.spec.ts), the workspace around each note at its
 * `/<slug>`. Nothing of the Payload admin is loaded on `/`.
 */

const BASE = 'http://localhost:3000'
const member: TestAccount = {
  password: 'e2e-pass-1234',
  role: 'user',
  username: `e2e-frontend-${Date.now().toString(36)}`,
}

const seed = createNoteSeeder()
/** The address of a note anyone can read (an account's). */
let noteUrl: string

test.describe('Frontend', () => {
  test.beforeAll(async () => {
    const { id } = await seedAccount(member)
    const note = await seed.note(`Sidebar note ${member.username}`, {
      content: [
        { content: [{ styles: {}, text: 'Getting started', type: 'text' }], props: { level: 1 }, type: 'heading' },
      ],
      owner: id,
    })
    noteUrl = `${BASE}/${note.slug}`
  })
  test.afterAll(async () => {
    await seed.cleanup()
    await deleteAccount(member.username)
  })

  test('can go on homepage', async ({ page }) => {
    const response = await page.goto(BASE)

    expect(response?.status()).toBe(200)
    await expect(page).toHaveTitle('Ink')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ink is a note editor that runs in your browser')
    await expect(page.locator('.bn-editor')).toBeVisible()
    await expect(page.locator('#sidebar')).toHaveCount(0)
  })

  test('a note page has the workspace, with a link to the admin in its sidebar', async ({ page }) => {
    await page.goto(noteUrl)
    await expect(page.getByRole('heading', { name: 'Getting started' })).toBeVisible()
    // The sidebar starts closed; its admin link shows once it is opened
    await page.getByRole('button', { name: 'Show sidebar' }).click()
    await expect(page.getByRole('link', { name: 'Admin panel' })).toHaveAttribute('href', '/payload')
  })

  test('the homepage is not the Payload admin (no dashboard, no login, no admin styles)', async ({ page }) => {
    await page.goto(BASE)

    await expect(page).toHaveURL(`${BASE}/`)
    await expect(page.locator('.dashboard')).toHaveCount(0)
    await expect(page.locator('form.login__form')).toHaveCount(0)
    const payloadFontFamily = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--text-body-family').trim(),
    )
    expect(payloadFontFamily).toBe('')
  })

  test('the homepage loads without errors', async ({ page }) => {
    const problems: string[] = []
    page.on('pageerror', (error) => problems.push(`page error: ${error.message}`))
    page.on('response', (response) => {
      if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`)
    })

    await page.goto(BASE)
    await page.waitForLoadState('networkidle')

    expect(problems).toEqual([])
  })

  test('a logged-in member (user role) also gets the website on /', async ({ page }) => {
    await loginAs(page, member)

    await page.goto(BASE)
    await expect(page).toHaveURL(`${BASE}/`)
    await expect(page.locator('.bn-editor')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
    await expect(page.getByText(member.username)).toHaveCount(0)
  })

  test('desktop: the sidebar starts closed, opens next to the note and can be resized', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(noteUrl)

    const sidebar = page.locator('#sidebar')
    // Closed at first, on every screen
    expect((await sidebar.boundingBox())?.width ?? 0).toBe(0)
    await page.getByRole('button', { name: 'Show sidebar' }).click()
    await expect(page.getByRole('button', { name: 'Hide sidebar' })).toBeVisible()
    await expect.poll(async () => (await sidebar.boundingBox())?.width ?? 0).toBeGreaterThan(150)
    // Only two panels: the sidebar and the note
    await expect(page.locator('[data-panel]')).toHaveCount(2)
    await expect(page.locator('#note-panel').getByRole('article', { name: 'Note' })).toContainText('Getting started')

    // Drag the sidebar's edge 100px to the right
    const separator = (await page.locator('#sidebar-separator').boundingBox())!
    const before = (await sidebar.boundingBox())!.width
    await page.mouse.move(separator.x + separator.width / 2, 400)
    await page.mouse.down()
    await page.mouse.move(separator.x + 100, 400, { steps: 10 })
    await page.mouse.up()
    expect((await sidebar.boundingBox())!.width).toBeGreaterThan(before + 50)

    // The button closes it
    await page.getByRole('button', { name: 'Hide sidebar' }).click()
    await expect(page.getByRole('button', { name: 'Show sidebar' })).toBeVisible()
    await expect.poll(async () => (await sidebar.boundingBox())?.width ?? 0).toBe(0)
  })

  test('mobile: the sidebar floats over the note and a link closes it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(noteUrl)

    await expect(page.getByRole('button', { name: 'Show sidebar' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Getting started' })).toBeVisible()
    expect((await page.locator('#sidebar').boundingBox())?.width ?? 0).toBe(0)
    const noteWidth = (await page.locator('#note-panel').boundingBox())!.width

    // It floats: the docked panel stays shut and the note keeps its width
    await page.getByRole('button', { name: 'Show sidebar' }).click()
    const floating = page.locator('#sidebar-peek')
    await expect(floating).toBeVisible()
    await expect(page.getByRole('button', { name: 'Hide sidebar' })).toBeVisible()
    expect((await page.locator('#sidebar').boundingBox())?.width ?? 0).toBe(0)
    expect((await page.locator('#note-panel').boundingBox())!.width).toBe(noteWidth)

    // A tap on one of its links closes it
    await floating.getByRole('link', { name: 'Folders' }).click()
    await expect(floating).toBeHidden()
    await expect(page.getByRole('button', { name: 'Show sidebar' })).toBeVisible()

    // So does a tap outside it
    await page.getByRole('button', { name: 'Show sidebar' }).click()
    await expect(floating).toBeVisible()
    await page.mouse.click(370, 400)
    await expect(floating).toBeHidden()
  })

  test('an unknown URL is a 404', async ({ page }) => {
    const response = await page.goto(`${BASE}/this-page-does-not-exist`)
    expect(response?.status()).toBe(404)
  })
})
