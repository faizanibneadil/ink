import { expect, test } from '@playwright/test'

import { cleanupTestUser, seedTestUser } from '../helpers/seedUser'

/* "Ink" stands for the site everywhere: the header, the sidebar, the admin (src/graphics) and the browser tab's icon. */

const BASE = 'http://localhost:3000'
const DARK = 'rgb(250, 250, 250)'

// Without any user the admin asks to create the first one, a page without the logo
test.beforeAll(() => seedTestUser())
test.afterAll(() => cleanupTestUser())

test('the header and the sidebar say Ink', async ({ page }) => {
  await page.goto(BASE)
  await expect(page.locator('header').getByRole('link', { name: 'Ink, home' }).first()).toHaveText('Ink')
  await page.getByRole('button', { name: 'Show sidebar' }).hover()
  await expect(page.locator('#sidebar').getByRole('link', { name: 'Ink, home' })).toHaveText('Ink')
})

test('the admin login page shows Ink, in a color for the theme', async ({ page }) => {
  const colors: string[] = []
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await page.goto(`${BASE}/payload/login`)
    const logo = page.getByRole('img', { name: 'Ink' })
    await expect(logo).toBeVisible()
    colors.push(await logo.evaluate((svg) => getComputedStyle(svg).fill))
  }
  expect(colors[0]).not.toBe(colors[1])
})

test('the tab icon is Ink on the website and in the admin, light on a dark theme', async ({ page }) => {
  for (const path of ['/', '/payload/login']) {
    await page.goto(`${BASE}${path}`)
    const icons = page.locator('link[rel="icon"]')
    await expect(icons).toHaveCount(2)
    await expect(icons.last()).toHaveAttribute('href', /\/icon\.svg$/)
  }
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto(`${BASE}/icon.svg`)
  expect(await page.locator('path').evaluate((path) => getComputedStyle(path).fill)).toBe(DARK)
})
