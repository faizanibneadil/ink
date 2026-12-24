import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { deleteAccount, loginAs, seedAccount, type TestAccount } from '../helpers/loginAs'
import { createNoteSeeder } from '../helpers/seedNotes'

/*
 * The search page (`/search`): a user gives a note a cover and an icon and makes it Public in Share, and anyone finds
 * it as a card.
 */

const BASE = 'http://localhost:3000'
const RUN = Date.now().toString(36)
const ICON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/icon.png')
const member: TestAccount = {
  password: 'e2e-pass-1234',
  role: 'user',
  username: `e2e-search-${RUN}`,
}
const TITLE = `Findable ${RUN}`

const seed = createNoteSeeder()
let slug: string
let owner: number

test.beforeAll(async () => {
  owner = (await seedAccount(member)).id
  const payload = await getPayload({ config })
  const note = await seed.note(TITLE, { owner, visibility: 'private' })
  slug = note.slug
  await payload.update({ collection: 'notes', data: { title: TITLE }, id: note.id, overrideAccess: true })
})
test.afterAll(async () => {
  await seed.cleanup()
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'media', overrideAccess: true, where: { 'createdBy.value': { equals: owner } } })
  await deleteAccount(member.username)
})

test('a note made Public in Share is found in search, with its cover, icon and title', async ({ browser, page }) => {
  await loginAs(page, member)
  await page.goto(`${BASE}/${slug}`)
  await page.getByLabel('Note cover').setInputFiles(ICON)
  await expect(page.getByRole('button', { name: 'Change cover' })).toBeVisible()
  await page.getByLabel('Note icon').setInputFiles(ICON)
  await expect(page.getByRole('button', { name: 'Change icon' })).toBeVisible()

  // A visitor who is not logged in, searching from the landing page
  const visitor = await (await browser.newContext()).newPage()
  await visitor.goto(BASE)
  const search = async () => {
    await visitor.getByRole('searchbox', { name: 'Search public notes' }).fill(`${RUN} findable`)
    await visitor.keyboard.press('Enter')
    await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(`Notes for “${RUN} findable”`)
  }
  await search()
  await expect(visitor.getByText('No public note matches.')).toBeVisible()
  await expect(visitor.getByRole('link', { name: 'Show all public notes' })).toBeVisible()
  // Google allows no ads on a page without content
  await expect(visitor.getByRole('complementary', { name: 'Advertisement' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Share' }).click()
  await page.getByRole('radio', { name: 'Public' }).click()
  await expect(page.getByText('People see this cover, the icon and the title in search.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeEnabled()

  await search()
  await expect(visitor.getByText('1 note', { exact: true })).toBeVisible()
  const card = visitor.getByRole('link', { name: TITLE })
  await expect(card.locator('img')).toHaveCount(2)
  for (const image of await card.locator('img').all()) {
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  }
  await card.click()
  await expect(visitor).toHaveURL(`${BASE}/${slug}`)
  await expect(visitor.locator('.bn-editor')).toHaveAttribute('contenteditable', 'false')
  await expect(visitor.getByRole('button', { name: 'Change cover' })).toHaveCount(0)
  await visitor.context().close()
})

test('ads: at both sides of the results, only the right one sticky; narrower, one above them', async ({ page }) => {
  const payload = await getPayload({ config })
  for (let n = 0; n < 24; n++) {
    const title = `Adcard ${RUN} ${n}`
    const { id } = await seed.note(title, { visibility: 'public' })
    await payload.update({ collection: 'notes', data: { title }, id, overrideAccess: true })
  }
  const ads = page.getByRole('complementary', { name: 'Advertisement' })

  await page.setViewportSize({ height: 800, width: 1280 })
  await page.goto(`${BASE}/search?q=${RUN}+adcard`)
  await expect(page.getByText('24 notes', { exact: true })).toBeVisible()
  await expect(ads).toHaveCount(2)
  const cards = (await page.getByRole('main').getByRole('list').last().boundingBox())!
  const [left, right] = [(await ads.first().boundingBox())!, (await ads.last().boundingBox())!]
  expect(left.x + left.width).toBeLessThan(cards.x)
  expect(right.x).toBeGreaterThan(cards.x + cards.width)
  await page.evaluate(() => window.scrollTo(0, 1000))
  await expect(ads.first()).not.toBeInViewport()
  await expect.poll(async () => (await ads.last().boundingBox())!.y).toBe(24)

  // Google allows no sticky ad on tablets and phones
  for (const width of [1024, 768, 390]) {
    await page.setViewportSize({ height: 800, width })
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(ads).toHaveCount(1)
    await expect(ads).toBeInViewport({ ratio: 1 })
    await page.evaluate(() => window.scrollTo(0, 1000))
    await expect(ads).not.toBeInViewport()
  }
})
