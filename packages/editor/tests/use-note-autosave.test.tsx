import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, it, vi } from 'vitest'

import { ApiError, type InkClient } from '../src/client'
import { useNoteAutosave } from '../src/useNoteAutosave'

type Autosave = ReturnType<typeof useNoteAutosave>

const createNote = vi.fn<InkClient['createNote']>()
const saveNote = vi.fn<InkClient['saveNote']>()
const client = { createNote, saveNote } as unknown as InkClient

const doc = (text: string) => [{ content: [{ text, type: 'text' }], type: 'heading' }]

const render = async (note: { id: string; revision: number } | null = null) => {
  const current: { autosave?: Autosave } = {}
  const Note = () => {
    current.autosave = useNoteAutosave({ client, note })
    return null
  }
  const root = createRoot(document.createElement('div'))
  await act(async () => root.render(<Note />))
  return { current: current as { autosave: Autosave }, root }
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  createNote.mockReset().mockResolvedValue({ id: 'one' })
  saveNote.mockReset().mockResolvedValue(1)
})

it('flush() resolves once the change made during a save is saved too', async () => {
  const { current, root } = await render()
  let endFirst: (revision?: number) => void = () => {}
  saveNote.mockImplementationOnce(() => new Promise((resolve) => (endFirst = resolve)))

  let flushed: boolean | undefined
  await act(async () => {
    current.autosave.onChange(doc('One'))
    void current.autosave.flush()
  })
  await act(async () => {
    current.autosave.onChange(doc('Two'))
    void current.autosave.flush().then((all) => (flushed = all))
  })
  expect(flushed).toBeUndefined()

  await act(async () => endFirst())
  expect(flushed).toBe(true)
  expect(createNote).toHaveBeenCalledTimes(1)
  expect(saveNote.mock.calls.map(([, { title }]) => title)).toEqual(['One', 'Two'])
  expect(current.autosave.status).toBe('saved')
  await act(async () => root.unmount())
})

it('flush() resolves to false when the save fails, and retry sends the text again', async () => {
  const { current, root } = await render()
  saveNote.mockRejectedValueOnce(new Error('offline'))
  let flushed: boolean | undefined
  await act(async () => {
    current.autosave.onChange(doc('Keep me'))
    flushed = await current.autosave.flush()
  })
  expect(flushed).toBe(false)
  expect(current.autosave.status).toBe('error')

  await act(async () => current.autosave.retry())
  expect(saveNote).toHaveBeenCalledTimes(2)
  expect(current.autosave.status).toBe('saved')
  await act(async () => root.unmount())
})

it('text changed somewhere else is not replaced until overwrite()', async () => {
  const { current, root } = await render({ id: 'one', revision: 4 })
  const sent = () => saveNote.mock.calls.map(([, , options]) => options?.revision)
  const edit = (text: string) =>
    act(async () => {
      current.autosave.onChange(doc(text))
      await current.autosave.flush()
    })
  saveNote.mockResolvedValueOnce(5)
  await edit('Mine')

  // Someone else saved revision 6: refused, and nothing more is sent until the person decides
  saveNote.mockRejectedValue(new ApiError('changed', 409))
  await edit('Mine 2')
  await edit('Mine 3')
  expect(current.autosave.status).toBe('conflict')
  expect(sent()).toEqual([4, 5])

  saveNote.mockResolvedValue(7)
  await act(async () => current.autosave.overwrite())
  expect(saveNote.mock.lastCall![1].title).toBe('Mine 3')
  expect(current.autosave.status).toBe('saved')
  await edit('Mine 4')
  expect(sent()).toEqual([4, 5, undefined, 7])
  await act(async () => root.unmount())
})

it('discard() forgets the text not saved', async () => {
  const { current, root } = await render({ id: 'one', revision: 1 })
  await act(async () => {
    current.autosave.onChange(doc('Never sent'))
    current.autosave.discard()
  })
  await act(async () => root.unmount())
  expect(saveNote).not.toHaveBeenCalled()
})

const hide = () => act(async () => void window.dispatchEvent(new Event('pagehide')))

it('a tab closed during a save says which text it sent before, and never goes without a revision', async () => {
  const { current, root } = await render({ id: 'one', revision: 4 })
  let refuse: (error: Error) => void = () => {}
  saveNote.mockImplementationOnce(() => new Promise((_, reject) => (refuse = reject)))
  await act(async () => {
    current.autosave.onChange(doc('One'))
    void current.autosave.flush()
  })
  await act(async () => current.autosave.onChange(doc('Two')))
  saveNote.mockResolvedValue(5)
  await hide()
  expect(saveNote.mock.lastCall![2]).toEqual({ keepalive: true, lastSent: doc('One'), revision: 4 })

  // "Two" got there first, so "One" is refused: nothing to ask about
  await act(async () => refuse(new ApiError('changed', 409)))
  expect(current.autosave.status).not.toBe('conflict')
  await act(async () => root.unmount())
  expect(saveNote).toHaveBeenCalledTimes(2)
})

it('during a conflict the tab does not close without asking, and sends nothing', async () => {
  const { current, root } = await render({ id: 'one', revision: 4 })
  saveNote.mockRejectedValueOnce(new ApiError('changed', 409))
  await act(async () => {
    current.autosave.onChange(doc('Mine'))
    await current.autosave.flush()
  })
  const closing = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
  expect(closing()).toBe(true)
  await hide()
  expect(saveNote).toHaveBeenCalledTimes(1)
  await act(async () => current.autosave.discard())
  expect(closing()).toBe(false)
  await act(async () => root.unmount())
})
