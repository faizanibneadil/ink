import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { InkNoteEditor } from '../src/InkNoteEditor'

// The editor itself (BlockNote) is not under test here: only how InkNoteEditor loads the note
vi.mock('../src/NoteEditor', () => ({ NoteEditor: () => <div data-testid="editor" /> }))

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockImplementation(
    async () =>
      new Response(
        JSON.stringify({ content: [], id: 'aB3dE5gH7jK', owner: null, title: 'Theory' }),
      ),
  )
})
afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

it('takes createInkClient options as a prop, and an inline options object does not reload the note', async () => {
  const container = document.createElement('div')
  const root = createRoot(container)
  const render = (baseUrl: string) =>
    act(async () => {
      root.render(<InkNoteEditor noteId="aB3dE5gH7jK" options={{ baseUrl, headers: { 'X-Test': '1' } }} />)
    })

  await render('https://ink.test')
  await render('https://ink.test') // new object, same values
  await render('https://ink.test')
  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [url, init] = fetchMock.mock.calls[0]!
  expect(String(url)).toBe('https://ink.test/api/notes/aB3dE5gH7jK?depth=1')
  expect(new Headers(init!.headers).get('X-Test')).toBe('1')
  expect(container.querySelector('[data-testid="editor"]')).not.toBeNull()

  // Another value: loads from there
  await render('https://other.test')
  expect(fetchMock).toHaveBeenCalledTimes(2)
  expect(String(fetchMock.mock.calls[1]![0])).toBe('https://other.test/api/notes/aB3dE5gH7jK?depth=1')
  await act(async () => root.unmount())
})
