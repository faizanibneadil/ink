import type { BlockNoteEditor } from '@blocknote/core'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { Editor, type EditorProps, type NoteBlock } from '../src/Editor'

/*
 * The diagram block (Mermaid) in the real editor, as a site that installs @ink/editor gets it. What needs a browser
 * (typing, layout, saving) is in apps/web/tests/e2e/diagram.e2e.spec.ts.
 */

const SOURCE = 'graph TD\n    A[Start] --> B[Stop]'
const DIAGRAM: NoteBlock = { content: SOURCE, type: 'diagram' }

/** Plain text, as the editor gives it back. */
const text = (value: string) => [{ styles: {}, text: value, type: 'text' }]

type SavedBlock = { content: unknown; type: string }
const onChange = vi.fn<NonNullable<EditorProps['onChange']>>()
const savedDocument = () => onChange.mock.lastCall?.[0] as SavedBlock[]

const roots: Root[] = []
const mount = async (props: EditorProps) => {
  const container = document.body.appendChild(document.createElement('div'))
  const root = createRoot(container)
  roots.push(root)
  await act(async () => root.render(<Editor onChange={onChange} {...props} />))
  return container
}

/** Waits for what is loaded when it is first needed (Pele, Shiki). */
const until = (check: () => void) =>
  vi.waitFor(async () => {
    await act(async () => {})
    check()
  }, 4000)

const paste = (container: HTMLElement, type: string, data: string) =>
  act(async () => {
    const clipboardData = new DataTransfer()
    clipboardData.setData(type, data)
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData })
    container.querySelector('.bn-editor')!.dispatchEvent(event)
  })

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(async () => {
  await act(async () => roots.splice(0).forEach((root) => root.unmount()))
  document.body.replaceChildren()
  onChange.mockReset()
  vi.restoreAllMocks()
})

it('draws a saved diagram from its source', async () => {
  const container = await mount({ initialContent: [DIAGRAM] })
  await until(() => expect(container.querySelector('[role="img"] svg')).not.toBeNull())
  expect(container.querySelector('[role="img"] svg')!.textContent).toContain('Start')
  expect(container.querySelector('[data-content-type="diagram"] code')!.textContent).toBe(SOURCE)
})

it('a bad source shows an error in place of the diagram, and the rest of the note still shows', async () => {
  const container = await mount({
    initialContent: [{ content: 'graph TD\n  A[', type: 'diagram' }, { content: 'After', type: 'paragraph' }],
  })
  const diagram = container.querySelector('[data-content-type="diagram"]')!
  await until(() => expect(diagram.querySelector('[role="alert"]')!.textContent).toContain('Parse error'))
  expect(diagram.querySelector('svg.pele')).toBeNull()
  expect(container.textContent).toContain('After')
})

it.each([
  ['Markdown', 'text/plain', '```mermaid\ngraph TD\n    A[Start] --> B[Stop]\n```\n\nText'],
  [
    'HTML',
    'text/html',
    '<pre><code class="language-mermaid">graph TD\n    A[Start] --&gt; B[Stop]</code></pre><p>Text</p>',
  ],
])('pasted %s: a mermaid code block becomes a diagram', async (_, type, markup) => {
  const container = await mount({})
  await paste(container, type, markup)
  expect(savedDocument()).toMatchObject([{ content: text(SOURCE), type: 'diagram' }, { type: 'paragraph' }])
})

it('pasted code blocks in other languages, or without one, stay code blocks', async () => {
  const container = await mount({})
  await paste(container, 'text/plain', '```typescript\nconst a = 1\n```\n\n```\ngraph TD\n```\n\nText')
  expect(savedDocument()).toMatchObject([
    { content: text('const a = 1'), props: { language: 'typescript' }, type: 'codeBlock' },
    { content: text('graph TD'), type: 'codeBlock' },
    { type: 'paragraph' },
  ])
})

it('a saved note with a diagram opens unchanged: line breaks, blank lines, quotes, Hindi and emoji', async () => {
  const content = 'graph TD\n\tA["<b>हाँ</b> & \'ok\' 🚀"] -->|"x"| B\n\n  %% end  '
  const container = await mount({
    initialContent: [{ type: 'paragraph' }, { content, type: 'diagram' }],
  })
  // A change elsewhere, so that the editor gives its document
  await paste(container, 'text/plain', 'Text')
  const saved = savedDocument()
  expect(saved[1]).toMatchObject({ content: text(content), type: 'diagram' })

  const reopened = await mount({ initialContent: JSON.parse(JSON.stringify(saved)) as NoteBlock[] })
  await paste(reopened, 'text/plain', 'More ')
  expect(savedDocument()[1]).toEqual(saved[1])
})

it('code blocks below a diagram keep their colours: nothing asks the highlighter for "mermaid"', async () => {
  const errors = vi.spyOn(console, 'error')
  const container = await mount({
    initialContent: [DIAGRAM, { content: 'const a = 1', props: { language: 'typescript' }, type: 'codeBlock' }],
  })
  await until(() => expect(container.querySelectorAll('.note-code-block .shiki').length).toBeGreaterThan(1))
  expect(container.querySelector('[data-content-type="diagram"] .shiki')).toBeNull()
  expect(errors.mock.calls.filter(([message]) => /highlight|mermaid/i.test(String(message)))).toEqual([])
})

it('the / menu offers the diagram once, and still no file blocks', async () => {
  const container = await mount({ autoFocus: true })
  // happy-dom has no typing: hand the "/" to the editor as the browser's input does
  const { view } = (container.querySelector('.bn-editor') as HTMLElement & { editor: { view: BlockNoteEditor['prosemirrorView'] } }).editor
  const { from, to } = view.state.selection
  await act(async () => view.someProp('handleTextInput', (typed) => typed(view, from, to, '/', () => view.state.tr.insertText('/'))))

  const titles = () =>
    [...document.querySelectorAll('.bn-suggestion-menu [role="option"]')].map((item) => item.textContent ?? '')
  await until(() => expect(titles().length).toBeGreaterThan(10))
  expect(titles().filter((title) => title.startsWith('Diagram'))).toHaveLength(1)
  expect(titles().filter((title) => /^(Image|Video|Audio|File)/.test(title))).toEqual([])
})

it('a note that can only be read shows its diagram, and a click does not open the source', async () => {
  const container = await mount({ editable: false, initialContent: [DIAGRAM] })
  await until(() => expect(container.querySelector('[role="img"] svg')).not.toBeNull())
  await act(async () => container.querySelector<HTMLElement>('[role="img"]')!.click())
  expect(container.querySelector('[data-content-type="diagram"] [data-open]')!.getAttribute('data-open')).toBe('false')
  expect(container.querySelector('.bn-editor')!.getAttribute('contenteditable')).toBe('false')
})

it('an editor closed while its diagram is being drawn leaves no error behind', async () => {
  const errors = vi.spyOn(console, 'error')
  await mount({ initialContent: [DIAGRAM] })
  await act(async () => roots.pop()!.unmount())
  const other = await mount({ initialContent: [DIAGRAM, { content: 'pie\n "Dogs" : 3', type: 'diagram' }] })
  await until(() => expect(other.querySelectorAll('svg.pele')).toHaveLength(2))
  expect(errors).not.toHaveBeenCalled()
})
