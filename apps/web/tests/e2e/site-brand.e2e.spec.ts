import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { createNoteSeeder, FIXTURE_IMAGES } from '../helpers/seedNotes'
import { idOf } from '../helpers/ids'

/*
 * The site logo and icon from the Settings global (src/utilities/getSiteSettings.ts) show in the Payload admin
 * (login page logo, src/graphics) and on the website (the sidebar's brand). The admin Icon: tests/int/site-brand.int.spec.ts.
 */

const BASE = 'http://localhost:3000'
const RUN = Date.now().toString(36)
const seed = createNoteSeeder()

let previous: { icon: number | null; logo: number | null }
let logoUrl: string


test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  const payload = await getPayload({ config })
  const settings = await payload.findGlobal({ depth: 0, slug: 'settings' })
  previous = { icon: idOf(settings.icon), logo: idOf(settings.logo) }

  const logo = await seed.media(FIXTURE_IMAGES.cover, `E2E brand logo ${RUN}`)
  const icon = await seed.media(FIXTURE_IMAGES.icon, `E2E brand icon ${RUN}`)
  logoUrl = logo.url!
  await payload.updateGlobal({ data: { icon: icon.id, logo: logo.id }, overrideAccess: true, slug: 'settings' })
})

test.afterAll(async () => {
  const payload = await getPayload({ config })
  await payload.updateGlobal({ data: previous, overrideAccess: true, slug: 'settings' })
  await seed.cleanup()
})

test('the admin login page shows the site logo', async ({ page }) => {
  await page.goto(`${BASE}/payload/login`)
  const logo = page.getByAltText(`E2E brand logo ${RUN}`)
  await expect(logo).toBeVisible()
  await expect(logo).toHaveAttribute('src', logoUrl)
  // The image is really served
  const response = await page.request.get(new URL(logoUrl, BASE).href)
  expect(response.status()).toBe(200)
})

test('the landing page shows the site logo', async ({ page }) => {
  await page.goto(BASE)
  await expect(page.getByAltText(`E2E brand logo ${RUN}`)).toHaveAttribute('src', logoUrl)
})

test('the website sidebar shows the site logo', async ({ page }) => {
  const { slug } = await seed.note(`Brand ${RUN}`)
  await page.goto(`${BASE}/${slug}`)
  await page.getByRole('button', { name: 'Show sidebar' }).hover()
  await expect(page.locator('#sidebar').getByAltText(`E2E brand logo ${RUN}`)).toHaveAttribute('src', logoUrl)
})
