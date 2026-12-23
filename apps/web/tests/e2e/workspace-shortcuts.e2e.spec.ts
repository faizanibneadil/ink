import { expect, type Page, test } from '@playwright/test'

import { createNoteSeeder } from '../helpers/seedNotes'

/*
 * The website's keyboard shortcuts (src/components/Frontend/Workspace.tsx): ⌘B / Ctrl+B toggles the sidebar, Escape
 * closes the floating one. The shortcut listener is added once, not again while the sidebar is resized.
 */

const BASE = 'http://localhost:3000'

const sidebarWidth = async (page: Page) => (await page.locator('#sidebar').boundingBox())?.width ?? 0

const seed = createNoteSeeder()
let noteUrl: string

test.beforeAll(async () => {
  noteUrl = `${BASE}/${(await seed.note(`Shortcuts ${Date.now().toString(36)}`)).slug}`
})
test.afterAll(() => seed.cleanup())

test.beforeEach(async ({ page }) => {
  // Counts the `keydown` listeners added to the document
  await page.addInitScript(() => {
    const win = window as unknown as { __keydownListeners: number }
    win.__keydownListeners = 0
    const add = document.addEventListener.bind(document)
    document.addEventListener = ((type: string, ...rest: [EventListenerOrEventListenerObject, never]) => {
      if (type === 'keydown') win.__keydownListeners++
      return add(type, ...rest)
    }) as typeof document.addEventListener
  })
  await page.setViewportSize({ height: 800, width: 1280 })
  await page.goto(noteUrl)
  await expect(page.getByRole('button', { name: 'Show sidebar' })).toBeVisible()
  // The editor adds its own listeners when it loads
  await expect(page.locator('.bn-editor')).toBeVisible()
})

test('Ctrl+B toggles the sidebar, which reopens at the width it was resized to', async ({ page }) => {
  await page.keyboard.press('Control+b')
  await expect(page.getByRole('button', { name: 'Hide sidebar' })).toBeVisible()
  await expect.poll(() => sidebarWidth(page)).toBeGreaterThan(150)

  const listeners = () => page.evaluate(() => (window as unknown as { __keydownListeners: number }).__keydownListeners)
  // Once the open sidebar's own listeners are in (two reads 300ms apart agree)
  let before = -1
  await expect
    .poll(async () => {
      const previous = before
      before = await listeners()
      return before === previous
    }, { intervals: [300] })
    .toBe(true)

  // Drag the sidebar's edge 100px to the right
  const separator = (await page.locator('#sidebar-separator').boundingBox())!
  const start = await sidebarWidth(page)
  await page.mouse.move(separator.x + separator.width / 2, 400)
  await page.mouse.down()
  await page.mouse.move(separator.x + 100, 400, { steps: 20 })
  await page.mouse.up()
  await expect.poll(() => sidebarWidth(page)).toBeGreaterThan(start + 50)
  const resized = await sidebarWidth(page)
  expect(await listeners()).toBe(before)

  await page.keyboard.press('Control+b')
  await expect(page.getByRole('button', { name: 'Show sidebar' })).toBeVisible()
  await expect.poll(() => sidebarWidth(page)).toBe(0)

  await page.keyboard.press('Control+b')
  await expect.poll(async () => Math.abs((await sidebarWidth(page)) - resized)).toBeLessThan(2)
})

test('hovering the closed sidebar\'s button shows it floating; Escape closes it', async ({ page }) => {
  await page.getByRole('button', { name: 'Show sidebar' }).hover()
  await expect(page.locator('#sidebar-peek')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(page.locator('#sidebar-peek')).toHaveCount(0)
  expect(await sidebarWidth(page)).toBe(0)
})
