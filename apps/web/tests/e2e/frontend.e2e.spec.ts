import { expect, test } from '@playwright/test'

import { deleteAccount, loginAs, seedAccount, type TestAccount } from '../helpers/loginAs'
import { createNoteSeeder } from '../helpers/seedNotes'

/*
 * The website (src/app/(frontend)): its own root layout, separate from the Payload admin (src/app/(payload), at
 * `/payload`). The landing page is at `/` (its note: landing.e2e.spec.ts), each note at its `/<id>`: the same
 * design, with the sidebar behind the button before the site's name. Nothing of the Payload admin is loaded on `/`.
 */

const BASE = 'http://localhost:3000'
const member: TestAccount = {
  password: 'e2e-pass-1234',
  role: 'user',
  username: `e2e-frontend-${Date.now().toString(36)}`,
}

const seed = createNoteSeeder()
/** The address of a note anyone can read (an account's). */
let noteUrl: string
let memberId: number

test.describe('Frontend', () => {
  test.beforeAll(async () => {
    const { id } = await seedAccount(member)
    memberId = id
    const note = await seed.note(`Sidebar note ${member.username}`, {
      content: [
        { content: [{ styles: {}, text: 'Getting started', type: 'text' }], props: { level: 1 }, type: 'heading' },
      ],
      owner: id,
    })
    noteUrl = `${BASE}/${note.id}`
  })
  test.afterAll(async () => {
    await seed.cleanup()
    await deleteAccount(member.username)
  })

  test('can go on homepage', async ({ page }) => {
    const response = await page.goto(BASE)

    expect(response?.status()).toBe(200)
    await expect(page).toHaveTitle('Ink: free online notepad, no account needed')
    await expect(page.locator('.bn-editor')).toBeVisible()
    await expect(page.locator('#sidebar')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Your notes' })).toHaveCount(0)
  })

  test('no page links to the Payload dashboard: it is opened by its address', async ({ page }) => {
    for (const url of [BASE, noteUrl, `${BASE}/about`, `${BASE}/login`]) {
      await page.goto(url)
      await expect(page.locator('main, header, form').first()).toBeVisible()
      if (url !== `${BASE}/login`) {
        await page.getByRole('button', { name: 'Show sidebar' }).hover()
        await expect(page.locator('#sidebar').getByRole('button', { name: 'New', exact: true })).toBeVisible()
      }
      await expect(page.locator('a[href*="/payload"]')).toHaveCount(0)
    }
  })

  test('the theme switch is last in the header, and its choice stays after a reload', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto(BASE)
    const header = page.locator('header')
    await expect(header.getByRole('link', { name: 'Sign in' })).toBeVisible()
    await expect(header.locator('a, button').last()).toHaveAccessibleName('Dark theme')

    await header.getByRole('button', { name: 'Dark theme' }).click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.reload()
    await expect(header.getByRole('button', { name: 'Light theme' })).toBeVisible()

    // The sidebar has neither the switch nor the password login
    await page.getByRole('button', { name: 'Show sidebar' }).hover()
    await expect(page.locator('#sidebar').getByRole('button', { name: 'New', exact: true })).toBeVisible()
    await expect(page.locator('#sidebar').getByRole('button', { name: /theme/ })).toHaveCount(0)
    await expect(page.locator('#sidebar a[href="/login"]')).toHaveCount(0)
  })

  test('a member (user role) cannot open the Payload dashboard by its address', async ({ page }) => {
    await loginAs(page, member)
    await page.goto(`${BASE}/payload`)
    await expect(page.getByText(/not allowed|unauthorized/i).first()).toBeVisible()
    await expect(page.locator('.dashboard')).toHaveCount(0)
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
    await loginAs(page, member)

    await page.goto(BASE)
    await expect(page).toHaveURL(`${BASE}/`)
    await expect(page.locator('.bn-editor')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible()
    await expect(page.getByText(member.username)).toHaveCount(0)
  })

  for (const where of ['landing page', 'note page']) {
    test(`${where}: the sidebar opens on hover, a click does not keep it open`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 })
      await page.goto(where === 'landing page' ? BASE : noteUrl)
      await expect(page.locator('.bn-editor')).toBeVisible()
      const sidebar = page.locator('#sidebar')
      await expect(sidebar).toHaveCount(0)

      await page.getByRole('button', { name: 'Show sidebar' }).hover()
      await expect(sidebar.getByRole('button', { name: 'New', exact: true })).toBeVisible()
      await page.mouse.down()
      await page.mouse.up()
      await expect(sidebar).toBeVisible()
      await page.mouse.move(900, 500)
      await expect(sidebar).toHaveCount(0)
    })
  }

  test('the sidebar opens when the mouse is on its button before the page has loaded', async ({ page }) => {
    await page.goto(BASE, { waitUntil: 'commit' })
    await page.getByRole('button', { name: 'Show sidebar' }).hover()
    await expect(page.locator('#sidebar')).toBeVisible()
  })

  test('desktop: the sidebar can be resized, and keeps its width', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(noteUrl)
    await expect(page.locator('.bn-editor')).toBeVisible()
    const sidebar = page.locator('#sidebar')
    const button = page.getByRole('button', { name: 'Show sidebar' })
    const width = async () => (await sidebar.boundingBox())!.width

    await button.hover()
    await expect(sidebar.getByRole('button', { name: 'New', exact: true })).toBeVisible()
    const before = await width()
    await page.mouse.move(before - 1, 400)
    await page.mouse.down()
    await page.mouse.move(before + 99, 400, { steps: 10 })
    await page.mouse.up()
    expect(await width()).toBeGreaterThan(before + 50)
    const after = await width()

    await page.mouse.move(1000, 500)
    await expect(sidebar).toHaveCount(0)
    await button.hover()
    await expect.poll(width).toBe(after)
  })

  test('keyboard: Enter opens the sidebar, Escape closes it and returns to the button', async ({ page }) => {
    await page.goto(noteUrl)
    await expect(page.locator('.bn-editor')).toBeVisible()
    const button = page.getByRole('button', { name: 'Show sidebar' })
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: 'Hide sidebar' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.locator('#sidebar')).toHaveCount(0)
    await expect(button).toBeFocused()
  })

  test.describe('touch', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

    test('a tap opens the sidebar over the note; a link or a tap outside closes it', async ({ page }) => {
      await loginAs(page, member)
      await page.goto(noteUrl)
      await expect(page.getByRole('heading', { name: 'Getting started' })).toBeVisible()
      const sidebar = page.locator('#sidebar')
      const button = page.getByRole('button', { name: 'Show sidebar' })

      await button.tap()
      await sidebar.getByRole('link', { name: `Sidebar note ${member.username}` }).tap()
      await expect(sidebar).toHaveCount(0)

      await button.tap()
      await expect(sidebar).toBeVisible()
      await page.touchscreen.tap(370, 400)
      await expect(sidebar).toHaveCount(0)
    })
  })

  test('no pictures in a note: not in the / menu, not by pasting; an old drawing still shows and can be moved', async ({ page }) => {
    const drawing = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="teal"/></svg>')}`
    await loginAs(page, member)
    const note = await seed.note(`Drawing ${member.username}`, {
      content: [
        { content: 'Before', type: 'paragraph' },
        { props: { url: drawing }, type: 'image' },
        { content: 'After', type: 'paragraph' },
      ],
      owner: memberId,
    })
    await page.goto(`${BASE}/${note.id}`)
    const editor = page.locator('.bn-editor')
    const image = editor.locator('img')
    await expect(image).toHaveAttribute('src', drawing)
    expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(120)

    await image.click()
    const toolbar = page.locator('.bn-formatting-toolbar')
    await expect(toolbar).toBeVisible()
    await expect(toolbar.getByRole('button', { name: /replace/i })).toHaveCount(0)

    // Moved below "After" with cut and paste
    await page.keyboard.press('ControlOrMeta+x')
    await expect(image).toHaveCount(0)
    await editor.getByText('After').click()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await page.keyboard.press('ControlOrMeta+v')
    await expect(image).toHaveAttribute('src', drawing)

    // The drawing's toolbar covers the text until the drawing is no longer selected
    await page.keyboard.press('ArrowUp')
    await expect(toolbar).toHaveCount(0)
    await editor.getByText('Before').click()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    for (const [type, text] of [
      ['text/html', '<p>Pasted text</p><img src="https://example.com/a.png"><figure><img src="https://example.com/b.png"></figure>'],
      ['text/plain', '# Pasted markdown\n\n![c](https://example.com/c.png)\n\nend'],
    ]) {
      await editor.evaluate(
        (element, [type, text]) => {
          const clipboardData = new DataTransfer()
          clipboardData.setData(type, text)
          element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }))
        },
        [type, text] as const,
      )
    }
    await expect(editor).toContainText('Pasted text')
    await expect(editor).toContainText('Pasted markdown')
    await expect(image).toHaveCount(1)

    await editor.getByText('After').click()
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await page.keyboard.type('/')
    const menu = page.locator('.bn-suggestion-menu')
    await expect(menu.getByText('Heading 1', { exact: true }).first()).toBeVisible()
    for (const name of ['Image', 'Video', 'Audio', 'File']) {
      await expect(menu.getByText(name, { exact: true })).toHaveCount(0)
    }
    await page.keyboard.type('table')
    await page.keyboard.press('Enter')
    await expect(editor.locator('table')).toBeVisible()
  })

  test('an unknown URL is a 404', async ({ page }) => {
    const response = await page.goto(`${BASE}/this-page-does-not-exist`)
    expect(response?.status()).toBe(404)
  })
})
