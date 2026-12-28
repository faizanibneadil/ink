import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, type InkClient } from '../src/client'
import { NOTE_CONTENT_MAX_BYTES } from '../src/constants'
import { getUnsavedNote, keepUnsavedNote, listUnsavedNotes } from '../src/unsaved-notes'
import { LIMIT_RETRY_DELAY, SAVE_DELAY, useNoteAutosave } from '../src/useNoteAutosave'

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

const edit = (current: { autosave: Autosave }, document: unknown[]) =>
  act(async () => {
    current.autosave.onChange(document)
    await vi.advanceTimersByTimeAsync(SAVE_DELAY)
  })

const leavePage = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented ? 'asks' : 'leaves'
}

it('too many saves: keeps the text, waits, then saves the newest by itself', async () => {
  vi.useFakeTimers()
  const { current, root } = await render({ id: 'one', revision: 1 })
  saveNote.mockRejectedValueOnce(new ApiError('Too many', 429))
  await edit(current, doc('One'))
  expect(current.autosave.status).toBe('limited')
  expect(leavePage()).toBe('asks')

  // More typing does not send more requests
  await edit(current, doc('Two'))
  await edit(current, doc('Three'))
  expect(saveNote).toHaveBeenCalledTimes(1)

  await act(async () => vi.advanceTimersByTimeAsync(LIMIT_RETRY_DELAY))
  expect(saveNote.mock.calls.map(([, { title }]) => title)).toEqual(['One', 'Three'])
  expect(current.autosave.status).toBe('saved')
  expect(leavePage()).toBe('leaves')
  await act(async () => root.unmount())
  vi.useRealTimers()
})

it('too many saves: the text is still sent after leaving for another page of the site', async () => {
  vi.useFakeTimers()
  const { current, root } = await render({ id: 'one', revision: 1 })
  saveNote.mockRejectedValueOnce(new ApiError('Too many', 429))
  saveNote.mockRejectedValueOnce(new ApiError('Too many', 429))
  await edit(current, doc('Keep me'))
  await act(async () => root.unmount())
  await vi.advanceTimersByTimeAsync(LIMIT_RETRY_DELAY)
  expect(saveNote).toHaveBeenCalledTimes(3)
  expect(saveNote.mock.lastCall![1].title).toBe('Keep me')
  vi.useRealTimers()
})

it('a new note that is refused is not created again on every change', async () => {
  vi.useFakeTimers()
  const { current, root } = await render()
  createNote.mockRejectedValue(new ApiError('Too many', 429))
  for (const text of ['O', 'On', 'One']) {
    await act(async () => {
      current.autosave.onChange(doc(text))
      await vi.advanceTimersByTimeAsync(100)
    })
  }
  expect(createNote).toHaveBeenCalledTimes(1)
  await act(async () => vi.advanceTimersByTimeAsync(SAVE_DELAY))
  expect(createNote).toHaveBeenCalledTimes(2)
  expect(current.autosave.status).toBe('limited')

  createNote.mockResolvedValue({ id: 'one' })
  await act(async () => vi.advanceTimersByTimeAsync(LIMIT_RETRY_DELAY))
  expect(saveNote.mock.lastCall![1].title).toBe('One')
  expect(current.autosave.status).toBe('saved')
  await act(async () => root.unmount())
  vi.useRealTimers()
})

it('a note over the size limit is not sent, and is saved once it is shorter', async () => {
  vi.useFakeTimers()
  const { current, root } = await render({ id: 'one', revision: 1 })
  await edit(current, doc('x'.repeat(NOTE_CONTENT_MAX_BYTES)))
  expect(saveNote).not.toHaveBeenCalled()
  expect(current.autosave.status).toBe('too-large')
  expect(leavePage()).toBe('asks')

  await edit(current, doc('Short'))
  expect(saveNote).toHaveBeenCalledTimes(1)
  expect(current.autosave.status).toBe('saved')
  await act(async () => root.unmount())
  vi.useRealTimers()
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

it('a save refused after newer text was saved does not bring the older text back', async () => {
  vi.useFakeTimers()
  const { current, root } = await render({ id: 'one', revision: 4 })
  let refuse: (error: Error) => void = () => {}
  saveNote.mockImplementationOnce(() => new Promise((_, reject) => (refuse = reject)))
  await edit(current, doc('Older'))
  await act(async () => current.autosave.onChange(doc('Newer')))
  await hide()
  await act(async () => refuse(new ApiError('Too many', 429)))
  await act(async () => vi.advanceTimersByTimeAsync(LIMIT_RETRY_DELAY))
  expect(saveNote.mock.calls.map(([, { title }]) => title)).toEqual(['Older', 'Newer'])
  expect(current.autosave.status).toBe('saved')
  await act(async () => root.unmount())
  vi.useRealTimers()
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
