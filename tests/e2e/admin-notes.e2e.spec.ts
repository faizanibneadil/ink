import { expect, type Page, test } from '@playwright/test'

import type { Note } from '../../src/payload-types.js'
import { deleteAccount, loginAs, seedAccount, type TestAccount } from '../helpers/loginAs'
import { createNoteSeeder, noteWithCodeBlock } from '../helpers/seedNotes'

/*
 * The notes edit view in the Payload admin (`/payload/collections/notes/:id`) keeps Payload's own editor: the
 * `default` Lexical view (fixed toolbar, Monaco code block), not the `notion` view (src/views/config.tsx).
 */

const ADMIN = 'http://localhost:3000/payload'
const RUN = Date.now().toString(36)
const seed = createNoteSeeder()
const admin: TestAccount = { password: 'e2e-pass-1234', role: 'admin', username: `e2e-notes-admin-${RUN}` }

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  await seedAccount(admin)
})

test.afterAll(async () => {
  await seed.cleanup()
  await deleteAccount(admin.username)
})

const watchProblems = (page: Page) => {
  const problems: string[] = []
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
  page.on('response', (response) => {
    if (response.status() >= 500) problems.push(`${response.status()} ${response.url()}`)
  })
  return problems
}

test('notes edit view: default view, fixed toolbar, no visible view selector', async ({ page }) => {
  const note = await seed.note(`E2E admin note ${RUN}`)
  const problems = watchProblems(page)
  await loginAs(page, admin)
  await page.goto(`${ADMIN}/collections/notes/${note.id}`)
  const field = page.locator('.notion-field[data-lexical-view]')
  await expect(field).toHaveAttribute('data-lexical-view', 'default', { timeout: 60000 })
  await expect(page.locator('.fixed-toolbar')).toBeVisible()
  await expect(page.locator('.notion-field .rich-text-lexical__label-row')).toBeVisible()
  // Payload renders the selector (the field has a second view); it must not be visible in the admin
  await expect(page.locator('.lexical-view-selector')).toBeHidden()
  expect(problems).toEqual([])
})

test('the notes edit view renders the admin code block, not the Notion one', async ({ page }) => {
  const note: Note = await seed.noteWithContent(
    noteWithCodeBlock(`E2E admin code ${RUN}`, { code: 'const a = 1', filename: 'a.ts', language: 'ts' }),
  )
  await loginAs(page, admin)
  await page.goto(`${ADMIN}/collections/notes/${note.id}`)
  await expect(page.locator('.notion-field[data-lexical-view="default"]')).toBeVisible({ timeout: 60000 })
  await expect(page.locator('.ink-code-block')).toBeVisible({ timeout: 60000 })
  await expect(page.getByTestId('notion-code-block')).toHaveCount(0)
})
