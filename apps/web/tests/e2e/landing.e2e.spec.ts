import { expect, type Page, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { deleteAccount, seedAccount, type TestAccount } from '../helpers/loginAs'

/*
 * The landing page's note (src/components/Frontend/Landing/LandingNote.tsx): "Take a note" in the hero and in the
 * closing section opens a real note on the page, and the address stays `/`.
 */

const BASE = 'http://localhost:3000'
const RUN = Date.now().toString(36)
const member: TestAccount = {
  password: 'e2e-pass-1234',
  role: 'user',
  username: `e2e-landing-${RUN}`,
}

const editor = (page: Page) => page.locator('.bn-editor')
const take = (page: Page, place: 'cta' | 'hero') => {
  const buttons = page.getByRole('button', { name: /^(Take a|Continue your) note$/ })
  return (place === 'hero' ? buttons.first() : buttons.last()).click()
}
const saved = (page: Page) =>
  expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible({ timeout: 10000 })

const notesTitled = async (title: string) => {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'notes',
    depth: 0,
    overrideAccess: true,
    where: { title: { like: title } },
  })
  return docs
}

test.beforeAll(() => seedAccount(member))
test.afterAll(async () => {
  const payload = await getPayload({ config })
  await payload.delete({
    collection: 'notes',
    overrideAccess: true,
    where: { title: { like: RUN } },
  })
  await deleteAccount(member.username)
})

for (const place of ['hero', 'cta'] as const) {
  test(`${place}: Take a note writes a note on the page, saved, and the address stays /`, async ({
    page,
  }) => {
    const title = `Landing ${place} ${RUN}`
    await page.goto(BASE)
    await take(page, place)
    await expect(editor(page)).toBeFocused()
    await expect(page.getByText('Nothing is saved until you type.')).toBeInViewport()
    expect(await notesTitled(title)).toHaveLength(0)

    await page.keyboard.type(title)
    await saved(page)
    await expect(page).toHaveURL(`${BASE}/`)
    const notes = await notesTitled(title)
    expect(notes).toHaveLength(1)
    expect(notes[0]!.owner ?? null).toBeNull()

    // Closed and opened in the other place: the same note
    await page.getByRole('button', { name: 'Close' }).click()
    await expect(editor(page)).toHaveCount(0)
    await take(page, place === 'hero' ? 'cta' : 'hero')
    await expect(editor(page)).toContainText(title)
  })
}

test('a refresh right after a new title keeps the note, and Your notes opens it', async ({
  page,
}) => {
  await page.goto(BASE)
  await take(page, 'hero')
  await expect(editor(page)).toBeFocused()
  await page.keyboard.type(`Early ${RUN}`)
  await saved(page)
  // The save of this change is still waiting when the page goes away
  await page.keyboard.type(' later')
  await page.reload()
  await expect(editor(page)).toContainText(`Early ${RUN} later`)
  await expect(page).toHaveURL(`${BASE}/`)

  await page.getByRole('link', { name: 'Your notes' }).click()
  await expect(page).toHaveURL(new RegExp(`/early-${RUN}-later$`))
  await expect(editor(page)).toContainText(`Early ${RUN} later`)
})

test('signing in from the landing page returns to it and moves the note into the account', async ({
  page,
}) => {
  const title = `Claimed ${RUN}`
  await page.goto(BASE)
  await take(page, 'hero')
  await expect(editor(page)).toBeFocused()
  await page.keyboard.type(title)
  await saved(page)

  // Without Google's secrets (as in tests) Sign in is the login page; both come back to `/`
  await page
    .getByRole('region', { name: 'Your note' })
    .getByRole('link', { name: 'Sign in' })
    .click()
  await page.getByLabel('Username').fill(member.username)
  await page.getByLabel('Password').fill(member.password)
  await page.getByRole('button', { name: 'Log in' }).click()
  await page.waitForURL(`${BASE}/`)

  await expect(editor(page)).toContainText(title)
  await expect(page.getByText('This note is in your account.')).toBeVisible()
  await expect(page.getByText(member.username)).toBeVisible()
  expect((await notesTitled(title))[0]!.owner).toBeTruthy()
})
