import { expect, type Page, test } from '@playwright/test'
import { getPayload } from 'payload'

import { GUEST_NOTES_STORAGE_KEY, NOTE_SECRET_HEADER } from '../../src/constants.js'
import config from '../../src/payload.config.js'
import { deleteAccount, seedAccount, type TestAccount } from '../helpers/loginAs'
import { createNoteSeeder } from '../helpers/seedNotes'

/* Typing # in a note lists the visitor's other notes; the one picked becomes a link (packages/editor/src/NoteMenu.tsx). */

const BASE = 'http://localhost:3000'
const RUN = Date.now().toString(36)
const account = (name: string): TestAccount => ({
  password: 'e2e-pass-1234',
  role: 'user',
  username: `e2e-links-${name}-${RUN}`,
})
const writer = account('writer')
const seed = createNoteSeeder()
let writerId: number
/** The writer's 75 notes: three pages of the menu. */
const COUNT = 75

test.beforeAll(async () => {
  // Never the first user of an empty database, who becomes an admin
  const { id: otherId } = await seedAccount(account('first'))
  writerId = (await seedAccount(writer)).id
  await seed.note('Lesson of someone else', { owner: otherId })
  for (let n = 1; n <= COUNT; n++) {
    await seed.note(`Lesson ${n}`, { owner: writerId, visibility: 'private' })
  }
})
test.afterAll(async () => {
  await seed.cleanup()
  for (const { username } of [writer, account('first')]) await deleteAccount(username)
})

const editor = (page: Page) => page.locator('.bn-editor')
const search = (page: Page) => page.getByRole('combobox', { name: 'Search your notes' })
const options = (page: Page) => page.getByRole('option')
const noteLink = (page: Page) => page.locator('.bn-editor a.note-link')
const saved = (page: Page) =>
  page.waitForResponse((res) => res.request().method() === 'PATCH' && res.ok(), { timeout: 10000 })

const text = (value: string) => ({ content: [{ styles: {}, text: value, type: 'text' }], type: 'paragraph' })

/** A note of the writer, open while logged in, with the cursor at the end of its text. */
const openNote = async (page: Page, content: unknown[]) => {
  const { id } = await seed.note('Open note', { content, owner: writerId, visibility: 'private' })
  const { password, username } = writer
  await page.request.post(`${BASE}/api/users/login`, { data: { password, username } })
  await page.goto(`${BASE}/${id}`)
  await editor(page).getByRole('paragraph').first().click()
  await page.keyboard.press('End')
  return id
}

test('a user finds a note by its title and links to it', async ({ context, page }) => {
  const target = await seed.note('Graph theory', { owner: writerId, visibility: 'private' })
  const id = await openNote(page, [text('See')])

  // Without a pause: what is typed right after # is already the search
  await page.keyboard.type(' #theory gra')
  await expect(search(page)).toBeFocused()
  await expect(search(page)).toHaveValue('theory gra')
  await expect(options(page)).toHaveText(['Graph theory'])
  const save = saved(page)
  await page.keyboard.press('Enter')
  await page.keyboard.type('today')
  await expect(editor(page)).toContainText('See Graph theory today')
  await expect(noteLink(page)).toHaveAttribute('href', `/${target.id}`)
  await save

  // Copied and pasted, it is still a link to the note
  await page.keyboard.press('Shift+Home')
  await page.keyboard.press('ControlOrMeta+c')
  await page.keyboard.press('End')
  const pasted = saved(page)
  await page.keyboard.press('ControlOrMeta+v')
  await expect(noteLink(page)).toHaveCount(2)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(noteLink(page)).toHaveCount(1)
  await pasted

  const payload = await getPayload({ config })
  await payload.update({
    collection: 'notes',
    data: { content: [text('Trees')], title: 'Trees' },
    id: target.id,
    overrideAccess: true,
  })
  await page.goto(`${BASE}/${id}`)
  // The link is saved, and shows the note's title of today
  await expect(noteLink(page)).toHaveText('Trees')
  await editor(page).focus()
  const [opened] = await Promise.all([context.waitForEvent('page'), noteLink(page).click()])
  await expect(opened).toHaveURL(`${BASE}/${target.id}`)
  await expect(editor(opened)).toContainText('Trees')
  await expect(editor(page)).toBeFocused()
})

test('a click on a link leaves the cursor in the text, and a selection can start on it', async ({ context, page }) => {
  const link = { props: { noteId: 'someNote', title: 'Some note' }, type: 'noteLink' }
  const words = (value: string) => ({ styles: {}, text: value, type: 'text' })
  await openNote(page, [text('Links'), { content: [words('See '), link, words(' today')], type: 'paragraph' }])
  const { height, width, x, y } = (await noteLink(page).boundingBox())!
  await Promise.all([context.waitForEvent('page'), noteLink(page).click({ position: { x: width - 3, y: 5 } })])
  await page.keyboard.type('!')
  await expect(editor(page)).toContainText('See Some note! today')

  await page.mouse.move(x + 5, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width + 100, y + height / 2, { steps: 5 })
  await page.mouse.up()
  const save = saved(page)
  await page.keyboard.type('you')
  await expect(editor(page).getByRole('paragraph').nth(1)).toHaveText('See you')
  await save // Titled "Links" from now on: another "Open note" would be in the next tests' lists
  expect(context.pages()).toHaveLength(2)
})

test('Enter picks the first note: while the search is still loading, and before anything is searched', async ({
  page,
}) => {
  await seed.note('Slow sorting', { owner: writerId, visibility: 'private' })
  await openNote(page, [text('See')])
  await page.route(/\/api\/notes\?.*slow/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    await route.continue()
  })
  await page.keyboard.type(' #slow')
  await expect(options(page)).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(search(page)).toBeFocused()
  await expect(noteLink(page)).toHaveText('Slow sorting')
  await expect(editor(page)).toBeFocused()

  await page.keyboard.type('#')
  await expect(options(page).first()).toHaveAttribute('data-highlighted')
  const first = await options(page).first().textContent()
  await page.keyboard.press('Enter')
  await expect(noteLink(page)).toHaveText(['Slow sorting', first!])
})

test('the list loads as it is scrolled, with only the rows on screen in the page', async ({ page }) => {
  await openNote(page, [text('List')])
  const pages: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname === '/api/notes' && url.searchParams.has('page')) {
      pages.push(url.searchParams.get('page')!)
    }
  })
  await page.keyboard.type(' #')
  await expect(options(page).first()).toBeVisible()
  // The open note is not in its own list, and neither are other people's
  await expect(options(page).filter({ hasText: /Open note|someone else/ })).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(pages).toEqual(['1'])

  const list = page.getByRole('listbox')
  await expect
    .poll(async () => {
      await list.evaluate((element) => element.scrollBy(0, 400))
      expect(await options(page).count()).toBeLessThan(30)
      return options(page).filter({ hasText: /^Lesson 1$/ }).count()
    })
    .toBe(1)
  expect(pages).toEqual(['1', '2', '3'])

  // The arrow keys bring rows into view too
  await page.keyboard.type('lesson 7')
  await expect(options(page).first()).toHaveText('Lesson 75')
  for (let n = 0; n < 7; n++) await page.keyboard.press('ArrowDown')
  const active = page.locator('[role=option][data-highlighted]')
  await expect(active).toHaveCount(1)
  await expect(active).toBeInViewport()

  // Scrolled away, the highlighted row stays: the arrow keys go on from it, and Enter picks it
  for (let n = 0; n < 'lesson 7'.length; n++) await page.keyboard.press('Backspace')
  await expect(options(page).first()).toHaveAttribute('aria-setsize', '30')
  await page.keyboard.press('ArrowDown')
  const scrollAway = async () => {
    await list.hover()
    await page.keyboard.press('ArrowDown')
    const title = (await active.textContent())!
    await page.mouse.wheel(0, 700)
    await page.waitForTimeout(500)
    expect(await list.evaluate((element) => element.scrollTop)).toBeGreaterThan(600)
    await expect(active).toHaveText(title)
    await expect(active).not.toBeInViewport()
    expect(await options(page).count()).toBeLessThan(30)
    return title
  }
  await scrollAway()
  await page.keyboard.press('ArrowDown')
  await expect(active).toBeInViewport()
  const title = await scrollAway()
  await page.keyboard.press('Enter')
  await expect(noteLink(page)).toHaveText(title)
})

test('typing goes on in the style of the text the link is in', async ({ page }) => {
  const styles = { bold: true, font: "'Lora Variable', serif", textColor: 'red' }
  await openNote(page, [{ content: [{ styles, text: 'See', type: 'text' }], type: 'paragraph' }])
  await page.keyboard.type(' #lesson 33')
  await expect(options(page)).toHaveText(['Lesson 33'])
  await page.keyboard.press('Enter')
  await page.keyboard.type('today')
  await expect(editor(page)).toContainText('See Lesson 33 today')
  for (const style of ['strong', '[data-style-type=font]', '[data-style-type=textColor]']) {
    await expect(editor(page).locator(style).filter({ hasText: 'today' })).toHaveText(' today')
  }
})

test('# still makes headings, and is text when nothing is picked', async ({ page }) => {
  await openNote(page, [text(''), text('')])
  await page.keyboard.type('# Title')
  await expect(editor(page).getByRole('heading', { level: 1, name: 'Title' })).toBeVisible()
  await page.keyboard.press('Enter')
  await page.keyboard.type('## Part')
  await expect(editor(page).getByRole('heading', { level: 2, name: 'Part' })).toBeVisible()
  await page.keyboard.press('Enter')

  await page.keyboard.type('C# and #todo')
  await expect(search(page)).toHaveValue('todo')
  await page.keyboard.press('Escape')
  await expect(search(page)).toHaveCount(0)
  await page.keyboard.type(' later #')
  await expect(search(page)).toBeFocused()
  await page.keyboard.press('Backspace')
  await expect(search(page)).toHaveCount(0)
  await page.keyboard.type('done')
  await expect(editor(page)).toContainText('C# and #todo later done')
})

test('# opens the list over selected text, but not in inline code', async ({ page }) => {
  const code = { styles: { code: true }, text: 'npm', type: 'text' }
  await openNote(page, [text('old'), { content: [code], type: 'paragraph' }])
  await page.keyboard.press('Shift+Home')
  await page.keyboard.type('#lesson 75')
  await expect(options(page)).toHaveText(['Lesson 75'])
  await page.keyboard.press('Enter')
  await expect(editor(page).getByRole('paragraph').first()).toHaveText('Lesson 75 ')

  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('End')
  await page.keyboard.type(' #todo')
  await expect(editor(page).locator('code')).toHaveText('npm #todo')
  await expect(search(page)).toHaveCount(0)
})

test('a link with a broken title or id does not break the note', async ({ page }) => {
  const link = (noteId: string, title: unknown) => ({ props: { noteId, title }, type: 'noteLink' })
  const links = [link('__proto__', { a: 1 }), link('constructor', 'Old')]
  await openNote(page, [text('Before'), { content: links, type: 'paragraph' }])
  await expect(editor(page)).toContainText('Before')
  await expect(noteLink(page)).toHaveText(['Untitled', 'Old'])
})

test("a guest links to a note of this browser's list", async ({ page }) => {
  await page.goto(BASE)
  await page.evaluate(
    ([key, notes]) => localStorage.setItem(key!, notes!),
    [
      GUEST_NOTES_STORAGE_KEY,
      JSON.stringify([{ createdAt: '2026-01-01', id: 'guestNote01', secret: 'x', title: 'Recipes' }]),
    ],
  )
  await page.reload()
  await editor(page).getByRole('heading').first().click()
  await page.keyboard.type('#rec')
  await options(page).filter({ hasText: 'Recipes' }).click()
  await expect(noteLink(page)).toHaveAttribute('href', '/guestNote01')
  // The note it made is titled after the link
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? '[]').map(({ title }: { title: string }) => title),
        GUEST_NOTES_STORAGE_KEY,
      ),
    )
    .toEqual(['Recipes', 'Recipes'])

  // Not left behind in the database
  const made = await page.evaluate(
    (key) =>
      (JSON.parse(localStorage.getItem(key)!) as { id: string; secret: string }[]).find(({ id }) => id !== 'guestNote01')!,
    GUEST_NOTES_STORAGE_KEY,
  )
  const deleted = await page.request.delete(`${BASE}/api/notes/${made.id}`, {
    headers: { [NOTE_SECRET_HEADER]: made.secret },
  })
  expect(deleted.ok()).toBe(true)
})
