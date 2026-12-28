import { expect, type Page, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { createNoteSeeder } from '../helpers/seedNotes'

/*
 * The diagram block of the note editor (packages/editor/src/Editor.tsx): Mermaid source, drawn as an SVG in the note.
 * Its schema, pasting and highlighting: packages/editor/tests/diagram-block.test.tsx.
 */

const BASE = 'http://localhost:3000'
const RUN = Date.now().toString(36)

const noteIds: string[] = []
const seed = createNoteSeeder()

test.beforeEach(() => {
  // The first diagram also waits for the dev server to compile its renderer
  test.setTimeout(60000)
})
test.afterAll(async () => {
  await seed.cleanup()
  const payload = await getPayload({ config })
  for (const id of noteIds) {
    await payload.delete({ collection: 'notes', id, overrideAccess: true }).catch(() => {})
  }
})

const editor = (page: Page) => page.locator('.bn-editor')
const diagram = (page: Page) => editor(page).locator('[data-content-type="diagram"]')
const drawing = (page: Page) => diagram(page).getByRole('img', { name: 'Diagram' })
const source = (page: Page) => diagram(page).locator('code')
/** The source's popup: open or closed. */
const popup = (page: Page) => diagram(page).locator('[data-open]')
const okButton = (page: Page) => diagram(page).getByRole('button', { name: 'OK' })

const paste = (page: Page, text: string) =>
  editor(page).evaluate((element, text) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', text)
    element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }))
  }, text)

/** A guest's new note at its own address, with the title written and the cursor on the line below it. */
const newNote = async (page: Page, title: string) => {
  await page.goto(BASE)
  await page.getByRole('button', { name: 'Show sidebar' }).hover()
  await page.getByRole('button', { name: 'New', exact: true }).click()
  await page.waitForURL((url) => /^\/[0-9A-Za-z]{11}$/.test(url.pathname))
  noteIds.push(new URL(page.url()).pathname.slice(1))
  await expect(editor(page)).toBeVisible()
  await editor(page).click({ position: { x: 20, y: 20 } })
  await page.keyboard.type(title)
  await page.keyboard.press('Enter')
}

const insertDiagram = async (page: Page) => {
  await page.keyboard.type('/diagram')
  await expect(page.locator('.bn-suggestion-menu').getByText('Diagram', { exact: true })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(drawing(page)).toContainText('Start', { timeout: 30000 })
}

/** Replaces the source of the diagram whose popup is open. */
const writeSource = async (page: Page, lines: string[]) => {
  await page.keyboard.press('ControlOrMeta+a')
  for (const [index, line] of lines.entries()) {
    if (index) await page.keyboard.press('Enter')
    await page.keyboard.type(line)
  }
}

/** Until the server has this text. */
const savedWith = (page: Page, text: string) =>
  page.waitForResponse(
    (res) => res.request().method() === 'PATCH' && res.ok() && !!res.request().postData()?.includes(text),
    { timeout: 15000 },
  )

test('/diagram inserts a drawn diagram; its source redraws it, is saved, and is drawn after a reload', async ({
  page,
}) => {
  await newNote(page, `Diagram ${RUN}`)
  await insertDiagram(page)
  await expect(drawing(page).locator('svg')).toBeVisible()
  await expect(popup(page)).toHaveAttribute('data-open', 'false')

  await drawing(page).click()
  await expect(popup(page)).toHaveAttribute('data-open', 'true')
  const saved = savedWith(page, 'नमस्ते')
  await writeSource(page, ['sequenceDiagram', 'Alice->>Bob: नमस्ते 🙏'])
  await expect(drawing(page)).toContainText('Alice')
  await expect(drawing(page)).toContainText('नमस्ते 🙏')
  await expect(drawing(page)).not.toContainText('Start')
  await okButton(page).click()
  await expect(popup(page)).toHaveAttribute('data-open', 'false')
  await saved

  await page.reload()
  await expect(drawing(page)).toContainText('नमस्ते 🙏', { timeout: 30000 })
  await expect(source(page)).toHaveText('sequenceDiagram\nAlice->>Bob: नमस्ते 🙏')
})

test('a bad source shows why, keeps the note, and draws again once it is right', async ({ page }) => {
  await newNote(page, `Bad source ${RUN}`)
  await insertDiagram(page)
  await drawing(page).click()
  await writeSource(page, ['graph TD', 'A['])
  await expect(diagram(page).getByRole('alert')).toContainText('Parse error on line 2')

  await page.keyboard.press('Escape')
  await expect(popup(page)).toHaveAttribute('data-open', 'false')
  await expect(diagram(page).locator('svg.pele')).toHaveCount(0)
  await expect(editor(page)).toContainText(`Bad source ${RUN}`)

  await page.keyboard.press('Enter')
  await expect(popup(page)).toHaveAttribute('data-open', 'true')
  await page.keyboard.type('Fixed]')
  await expect(drawing(page)).toContainText('Fixed')
  await expect(diagram(page).getByRole('alert')).toBeHidden()
})

test('shared by link as "can read": a visitor sees the diagram and cannot change it', async ({ browser, page }) => {
  await newNote(page, `Shared diagram ${RUN}`)
  const saved = savedWith(page, 'A[Start]')
  await insertDiagram(page)
  await saved
  await page.getByRole('button', { name: 'Share' }).click()
  await page.getByRole('radio', { name: 'Link' }).click()
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeEnabled()

  const context = await browser.newContext()
  const visitor = await context.newPage()
  await visitor.goto(page.url())
  await expect(drawing(visitor)).toContainText('Start', { timeout: 30000 })
  await expect(editor(visitor)).toHaveAttribute('contenteditable', 'false')
  await drawing(visitor).click()
  await visitor.keyboard.type('x')
  await expect(popup(visitor)).toHaveAttribute('data-open', 'false')
  await expect(source(visitor)).toHaveText('graph TD\n    A[Start] --> B[Stop]')
  await context.close()
})

test('pasted Markdown: a mermaid block is a diagram, and a code block below it keeps its colours', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await newNote(page, `Pasted ${RUN}`)
  await paste(page, '```mermaid\ngraph LR\n  A[One] --> B[Two]\n```\n\n```typescript\nconst x: number = 1\n```\n\nend')

  await expect(drawing(page)).toContainText('One', { timeout: 30000 })
  const code = editor(page).locator('[data-content-type="codeBlock"]')
  await expect(code).toHaveCount(1)
  const keyword = code.locator('.shiki', { hasText: 'const' })
  await expect(keyword).toBeVisible()
  const color = (element: Element) => getComputedStyle(element).color
  expect(await keyword.evaluate(color)).not.toBe(await code.evaluate(color))
  expect(errors).toEqual([])
})

test('only the keyboard: Backspace deletes a diagram, undo and redo bring it back and forth', async ({ page }) => {
  await newNote(page, `Keys ${RUN}`)
  await insertDiagram(page)

  // Undo takes back together what was done within half a second
  await page.waitForTimeout(600)
  await page.keyboard.press('Enter')
  await expect(popup(page)).toHaveAttribute('data-open', 'true')
  await writeSource(page, ['graph TD', 'A[Changed]'])
  await expect(drawing(page)).toContainText('Changed')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(drawing(page)).toContainText('Start')
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(drawing(page)).toContainText('Changed')

  await page.waitForTimeout(600)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Backspace')
  await expect(diagram(page)).toHaveCount(0)
  await expect(editor(page)).toContainText(`Keys ${RUN}`)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(drawing(page)).toContainText('Changed')
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(diagram(page)).toHaveCount(0)
})

test('nothing in a diagram runs as code', async ({ page }) => {
  const dialogs: string[] = []
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message())
    await dialog.dismiss()
  })
  const note = await seed.note(`Unsafe ${RUN}`, {
    content: [
      'graph TD\nA["<img src=x onerror=alert(1)>One"] --> B["<script>alert(2)</script>Two"]\nclick A "javascript:alert(3)"',
      'sequenceDiagram\nparticipant A\nlink A: Site @ javascript:alert(4)\nA->>A: <svg onload=alert(5)>',
    ].map((content) => ({ content, type: 'diagram' })),
  })
  await page.goto(`${BASE}/${note.id}`)
  await expect(diagram(page).locator('svg.pele')).toHaveCount(2, { timeout: 30000 })
  await drawing(page).first().getByText('One').click()
  await expect(diagram(page).locator('script, img, foreignObject, [onload], [onerror], a[href^="javascript"]')).toHaveCount(0)
  expect(dialogs).toEqual([])
})

test('phone: a wide diagram and its open source stay within the page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await newNote(page, `Phone ${RUN}`)
  await paste(page, `\`\`\`mermaid\ngraph LR\n${Array.from({ length: 12 }, (_, i) => `N${i}[Step number ${i}] --> N${i + 1}`).join('\n')}\n\`\`\`\n\nend`)
  await expect(drawing(page)).toContainText('Step number 11', { timeout: 30000 })
  const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth)
  expect(await pageWidth()).toBe(390)
  await drawing(page).click()
  await expect(okButton(page)).toBeInViewport({ ratio: 1 })
  expect(await pageWidth()).toBe(390)
  // Its own size, scrolled sideways, not shrunk until it cannot be read
  const label = drawing(page).getByText('Step number 11')
  expect((await label.boundingBox())!.height).toBeGreaterThan(12)
  await expect(label).not.toBeInViewport()
  await label.scrollIntoViewIfNeeded()
  await expect(label).toBeInViewport()
  expect(await pageWidth()).toBe(390)
})

test('after OK the cursor is back in the note: the keyboard goes on working', async ({ page }) => {
  await newNote(page, `OK ${RUN}`)
  await insertDiagram(page)
  await drawing(page).click()
  await okButton(page).click()
  await expect(popup(page)).toHaveAttribute('data-open', 'false')
  await expect(editor(page)).toBeFocused()
})

test('Tab in the source indents it, and leaves the block where it is', async ({ page }) => {
  await newNote(page, `Tab ${RUN}`)
  await insertDiagram(page)
  await drawing(page).click()
  await writeSource(page, ['graph TD'])
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.type('A[Indented]')
  await expect(source(page)).toHaveText('graph TD\n  A[Indented]')
  await expect(editor(page).locator('.bn-block-group .bn-block-group')).toHaveCount(0)
})

test('Tab on a closed diagram changes nothing: its source is not in view', async ({ page }) => {
  await newNote(page, `Closed Tab ${RUN}`)
  await insertDiagram(page)
  await drawing(page).click()
  await page.keyboard.press('Escape')
  await expect(popup(page)).toHaveAttribute('data-open', 'false')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(source(page)).toHaveText('graph TD\n    A[Start] --> B[Stop]')
  await expect(editor(page).locator('.bn-block-group .bn-block-group')).toHaveCount(0)
  await expect(editor(page)).toBeFocused()
})

test('a diagram without a source: a click on its placeholder opens the source to write one', async ({ page }) => {
  await newNote(page, `Empty ${RUN}`)
  await insertDiagram(page)
  await drawing(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Backspace')
  await okButton(page).click()
  await expect(popup(page)).toHaveAttribute('data-open', 'false')

  await diagram(page).getByRole('button', { name: 'Add a Mermaid diagram' }).click()
  await expect(popup(page)).toHaveAttribute('data-open', 'true')
  await writeSource(page, ['graph TD', 'A[Written]'])
  await expect(drawing(page)).toContainText('Written')
})

test('dragged by its handle below another block, a diagram is still drawn and can be changed', async ({ page }) => {
  await newNote(page, `Drag ${RUN}`)
  await paste(page, '```mermaid\ngraph TD\nA[Moved]\n```\n\nTarget')
  await expect(drawing(page)).toContainText('Moved', { timeout: 30000 })
  const target = editor(page).getByText('Target', { exact: true })

  await drawing(page).hover()
  await page.locator('.bn-side-menu [draggable="true"]').hover()
  await page.mouse.down()
  const { height, x, y } = (await target.boundingBox())!
  await page.mouse.move(x + 60, y, { steps: 5 })
  await page.mouse.move(x + 60, y + height + 6, { steps: 5 })
  await page.mouse.up()

  const types = () =>
    editor(page).locator('[data-content-type]').evaluateAll((blocks) =>
      blocks.filter((block) => block.textContent).map((block) => block.getAttribute('data-content-type')),
    )
  await expect.poll(types).toEqual(['heading', 'paragraph', 'diagram'])
  await drawing(page).click()
  await writeSource(page, ['graph TD', 'A[Changed]'])
  await expect(drawing(page)).toContainText('Changed')
})

test('a click on a link in a diagram does not take the writer away from the note', async ({ page }) => {
  await newNote(page, `Link ${RUN}`)
  await paste(page, `\`\`\`mermaid\ngraph TD\nA[About]\nclick A "${BASE}/about"\n\`\`\`\n\nend`)
  await expect(drawing(page)).toContainText('About', { timeout: 30000 })
  const note = page.url()
  await drawing(page).getByText('About').click()
  await expect(popup(page)).toHaveAttribute('data-open', 'true')
  // The link would open a moment later
  await page.waitForTimeout(1500)
  expect(page.url()).toBe(note)
})

test('when the diagram renderer cannot be loaded, the rest of the note is still there', async ({ page }) => {
  const note = await seed.note(`Offline ${RUN}`, {
    content: [
      { content: 'Words that must stay', type: 'paragraph' },
      { content: 'graph TD\nA --> B', type: 'diagram' },
    ],
  })
  await page.route(/pele.*\.js/, (route) => route.abort())
  const failed = page.waitForEvent('requestfailed', { predicate: (request) => request.url().includes('pele'), timeout: 30000 })
  await page.goto(`${BASE}/${note.id}`)
  await failed
  await page.waitForTimeout(1000)
  await expect(editor(page)).toContainText('Words that must stay')
  await expect(diagram(page)).toContainText('The diagram could not be drawn')
})

test('a reader who clicks a link in a diagram gets a new tab', async ({ page }) => {
  const note = await seed.note(`Read link ${RUN}`, {
    content: [{ content: `graph TD\nA[About]\nclick A "${BASE}/about"`, type: 'diagram' }],
  })
  await page.goto(`${BASE}/${note.id}`)
  await expect(editor(page)).toHaveAttribute('contenteditable', 'false')
  const opened = page.waitForEvent('popup')
  await drawing(page).getByText('About').click({ timeout: 30000 })
  expect((await opened).url()).toBe(`${BASE}/about`)
  expect(page.url()).toBe(`${BASE}/${note.id}`)
})

test('a diagram does not load pictures from other sites', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('pictures.example')) asked.push(request.url())
  })
  const note = await seed.note(`Picture ${RUN}`, {
    content: [{ content: 'graph TD\nA@{ img: "https://pictures.example/a.png", label: "Photo" } --> B', type: 'diagram' }],
  })
  await page.goto(`${BASE}/${note.id}`)
  await expect(drawing(page)).toContainText('Photo', { timeout: 30000 })
  await expect(drawing(page).locator('image')).toHaveCount(0)
  expect(asked).toEqual([])
})
