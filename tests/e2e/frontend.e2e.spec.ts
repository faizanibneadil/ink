import { expect, test } from '@playwright/test'

import { deleteAccount, loginAs, seedAccount, type TestAccount } from '../helpers/loginAs'

/*
 * The website (src/app/(frontend)): its own root layout, separate from the Payload admin (src/app/(payload), at
 * `/payload`). Nothing of the Payload admin is loaded on `/`.
 */

const BASE = 'http://localhost:3000'
const member: TestAccount = {
  password: 'e2e-pass-1234',
  role: 'user',
  username: `e2e-frontend-${Date.now().toString(36)}`,
}

test.describe('Frontend', () => {
  test('can go on homepage', async ({ page }) => {
    const response = await page.goto(BASE)

    expect(response?.status()).toBe(200)
    await expect(page).toHaveTitle('Ink')
    await expect(page.getByRole('heading', { name: 'Ink' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Go to admin panel' })).toHaveAttribute('href', '/payload')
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
    await seedAccount(member)
    await loginAs(page, member)

    await page.goto(BASE)
    await expect(page).toHaveURL(`${BASE}/`)
    await expect(page.getByRole('heading', { name: 'Ink' })).toBeVisible()

    await deleteAccount(member.username)
  })

  test('desktop: the sidebar and the note panel are open and can be resized', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(BASE)

    const sidebar = page.locator('#sidebar')
    const notePanel = page.locator('#note-panel')
    await expect(page.getByRole('button', { name: 'Close sidebar' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Close note' })).toBeVisible()
    expect((await sidebar.boundingBox())?.width).toBeGreaterThan(150)
    await expect(notePanel.getByRole('complementary', { name: 'Note' })).toHaveText('Note')

    // Drag the sidebar's edge 100px to the right
    const separator = (await page.locator('#sidebar-separator').boundingBox())!
    const before = (await sidebar.boundingBox())!.width
    await page.mouse.move(separator.x + separator.width / 2, 400)
    await page.mouse.down()
    await page.mouse.move(separator.x + 100, 400, { steps: 10 })
    await page.mouse.up()
    expect((await sidebar.boundingBox())!.width).toBeGreaterThan(before + 50)

    // The button closes it
    await page.getByRole('button', { name: 'Close sidebar' }).click()
    await expect(page.getByRole('button', { name: 'Open sidebar' })).toBeVisible()
    expect((await sidebar.boundingBox())?.width ?? 0).toBe(0)
  })

  test('mobile: the side panels start closed and open with the buttons', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(BASE)

    await expect(page.getByRole('button', { name: 'Open sidebar' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Open note' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Ink' })).toBeVisible()
    expect((await page.locator('#sidebar').boundingBox())?.width ?? 0).toBe(0)
    expect((await page.locator('#note-panel').boundingBox())?.width ?? 0).toBe(0)

    await page.getByRole('button', { name: 'Open sidebar' }).click()
    await expect(page.getByRole('button', { name: 'Close sidebar' })).toBeVisible()
    expect((await page.locator('#sidebar').boundingBox())!.width).toBeGreaterThan(150)
  })

  test('an unknown URL is a 404', async ({ page }) => {
    const response = await page.goto(`${BASE}/this-page-does-not-exist`)
    expect(response?.status()).toBe(404)
  })
})
