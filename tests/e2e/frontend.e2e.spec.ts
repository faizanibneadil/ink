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

  test('an unknown URL is a 404', async ({ page }) => {
    const response = await page.goto(`${BASE}/this-page-does-not-exist`)
    expect(response?.status()).toBe(404)
  })
})
