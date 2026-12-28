import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, type InkClient } from '../src/client'
import { getUnsavedNote, keepUnsavedNote, listUnsavedNotes } from '../src/unsaved-notes'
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

describe('a login that has ended', () => {
  const USER = 7
  const getMe = vi.fn<InkClient['getMe']>()
  const signedIn = { ...client, getMe } as unknown as InkClient
  const refused = new ApiError('Forbidden', 403)

  const open = async (note: { content?: unknown; id: string; revision: number; unsaved?: boolean }) => {
    const current: { autosave?: Autosave } = {}
    const Note = () => {
      current.autosave = useNoteAutosave({ client: signedIn, note, userId: USER })
      return null
    }
    const root = createRoot(document.createElement('div'))
    await act(async () => root.render(<Note />))
    const edit = (text: string) =>
      act(async () => {
        current.autosave!.onChange(doc(text))
        await current.autosave!.flush()
      })
    return { current: current as { autosave: Autosave }, edit, root }
  }

  beforeEach(() => {
    localStorage.clear()
    getMe.mockReset().mockResolvedValue(null)
  })

  it('keeps the newest text with the revision it started from, until a save succeeds', async () => {
    const { current, edit, root } = await open({ id: 'one', revision: 4 })
    saveNote.mockRejectedValue(refused)
    await edit('Mine')
    expect(current.autosave.status).toBe('signed-out')
    await edit('Mine 2')
    expect(getUnsavedNote(USER, 'one')).toMatchObject({ content: doc('Mine 2'), revision: 4 })

    // Closing the page before the next save: kept at once
    await act(async () => {
      current.autosave.onChange(doc('Mine 3'))
      window.dispatchEvent(new Event('pagehide'))
    })
    expect(getUnsavedNote(USER, 'one')).toMatchObject({ content: doc('Mine 3'), revision: 4 })

    saveNote.mockResolvedValue(5)
    await edit('Mine 4')
    expect(current.autosave.status).toBe('saved')
    expect(getUnsavedNote(USER, 'one')).toBeNull()
    await act(async () => root.unmount())
  })

  it('also keeps it when somebody else is logged in now, but not for the user who still is', async () => {
    saveNote.mockRejectedValue(refused)
    getMe.mockResolvedValue({ id: USER })
    const mine = await open({ id: 'one', revision: 1 })
    await mine.edit('Deleted elsewhere')
    expect(mine.current.autosave.status).toBe('error')
    expect(getUnsavedNote(USER, 'one')).toBeNull()

    getMe.mockResolvedValue({ id: 8 })
    await mine.edit('Mine')
    expect(mine.current.autosave.status).toBe('signed-out')
    expect(listUnsavedNotes(8)).toEqual([])
    expect(listUnsavedNotes(USER)).toHaveLength(1)
    await act(async () => mine.root.unmount())
  })

  it('does not claim the text is kept when the browser refuses to store it', async () => {
    saveNote.mockRejectedValue(refused)
    vi.stubGlobal('localStorage', {
      setItem: () => {
        throw new Error('full')
      },
    })
    const { current, edit, root } = await open({ id: 'one', revision: 1 })
    await edit('Mine')
    expect(current.autosave.status).toBe('error')
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  })

  it('opening a note with kept text saves it, or asks when the note was changed since', async () => {
    const note = { content: doc('Kept'), id: 'one', revision: 4, unsaved: true }
    const keep = () => keepUnsavedNote({ content: note.content, id: 'one', revision: 4, userId: USER })
    keep()
    saveNote.mockRejectedValue(new ApiError('changed', 409))
    const first = await open(note)
    expect(first.current.autosave.status).toBe('conflict')
    expect(saveNote.mock.lastCall![2]?.revision).toBe(4)
    expect(getUnsavedNote(USER, 'one')).not.toBeNull()
    await act(async () => first.current.autosave.discard())
    expect(getUnsavedNote(USER, 'one')).toBeNull()
    await act(async () => first.root.unmount())

    keep()
    saveNote.mockResolvedValue(5)
    const second = await open(note)
    expect(second.current.autosave.status).toBe('saved')
    expect(getUnsavedNote(USER, 'one')).toBeNull()
    await act(async () => second.root.unmount())
  })
})
