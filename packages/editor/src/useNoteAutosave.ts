'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { InkClient } from './client'
import { ApiError, fitsKeepalive } from './client'
import { NOTE_CONTENT_MAX_BYTES, NOTE_UNTITLED } from './constants'
import { getGuestNote, updateGuestNote } from './guest-notes'
import { noteTitleFrom } from './note-title'

/**
 * Where a note's saving stands. `conflict`: its text was changed somewhere else since it was loaded here. `limited`: too
 * many notes or saves in a short time, saved again by itself after LIMIT_RETRY_DELAY. `too-large`: over
 * NOTE_CONTENT_MAX_BYTES, not saved until it is shorter.
 */
export type SaveStatus = 'conflict' | 'error' | 'limited' | 'saved' | 'saving' | 'too-large'

/** How long after the last change a note is saved (ms). */
export const SAVE_DELAY = 1000

/** How long after a save refused for coming too often it is sent again (ms): Ink's limits are per minute. */
export const LIMIT_RETRY_DELAY = 60_000

const hasStatus = (error: unknown, status: number) =>
  error instanceof ApiError && error.status === status

const isTooLarge = (content: unknown[]) =>
  new TextEncoder().encode(JSON.stringify(content)).byteLength > NOTE_CONTENT_MAX_BYTES

/** A saved note, as `onSaved` gets it. */
export type SavedNote = { guest: boolean; id: string; title: string }

export type NoteAutosaveOptions = {
  /** The Ink client the note is saved with (createInkClient). */
  client: InkClient
  /** How long after the last change the note is saved (ms). */
  delay?: number
  /** Whether the note is one of this browser's guest notes (saved with its secret). */
  guest?: boolean
  /**
   * The note being edited, or `null` for a note not created yet: the first change creates it (a guest's in this
   * browser, a logged-in user's in their account), with the edited document.
   */
  note: { id: string; revision?: number | null } | null
  /** Called once the note is created (only for `note: null`). */
  onCreated?: (note: { guest: boolean; id: string }) => void
  /** Called after every save, with the note's id and title. */
  onSaved?: (note: SavedNote) => void
}

/**
 * Saves a note as it is edited: about `delay` after the last change, one request at a time (a change made while a save
 * runs is sent when it ends), and once more when the tab is closed or hidden or the component unmounts. A failed save
 * keeps the document and sets `status` to `'error'`; `retry()` or the next change tries again. A save refused for coming
 * too often (`'limited'`) is sent again by itself, also after the component unmounts, and a document over the size limit
 * is kept, not sent (`'too-large'`); the browser asks before the tab is closed on either. A note not created yet
 * is created by its first change. A save never replaces text written somewhere else since the note was loaded: `status`
 * is then `'conflict'` until `overwrite()` (keep this text) or `discard()` (drop it, before loading the note again). The title is the document's first line (noteTitleFrom).
 *
 * Pass the returned `onChange` to the editor's `onChange`. Await `flush()` before opening the note somewhere else, so
 * that it loads with its last change.
 */
export const useNoteAutosave = ({
  client,
  delay = SAVE_DELAY,
  guest: guestAtStart = false,
  note,
  onCreated,
  onSaved,
}: NoteAutosaveOptions) => {
  const [status, setStatus] = useState<SaveStatus | null>(null)
  // The note's id and whether it is one of this browser's guest notes: unknown for a new note until created
  const [noteId, setNoteId] = useState<string | null>(note?.id ?? null)
  const [guest, setGuest] = useState(guestAtStart)
  const idRef = useRef<string | null>(note?.id ?? null)
  const guestRef = useRef(guestAtStart)
  const creating = useRef<Promise<string> | null>(null)
  // The newest document not sent yet; `null` when everything is saved or on its way
  const pending = useRef<unknown[] | null>(null)
  // The revision the document started from; `undefined` when not known, and the next save replaces what is there
  const revision = useRef(note?.revision ?? undefined)
  // The save going on, until everything pending is sent
  const saving = useRef<Promise<void> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Creating the note failed: it is tried again with the next save, not on every change
  const createFailed = useRef(false)
  // The text is only here, for a reason a new try does not solve right away
  const refused = useRef<'limited' | 'too-large' | null>(null)
  // The latest callbacks and client, without restarting the effects below when the caller passes new ones
  const latest = useRef<
    Pick<NoteAutosaveOptions, 'client' | 'onCreated' | 'onSaved'> & {
      flush?: () => Promise<boolean>
    }
  >({ client, onCreated, onSaved })
  useEffect(() => {
    latest.current = { ...latest.current, client, onCreated, onSaved }
  })

  /** The note's id, creating the note first for a new note (once, however many changes ask). */
  const ensureId = useCallback(async (): Promise<string> => {
    if (idRef.current !== null) return idRef.current
    creating.current ??= latest.current.client
      .createNote(pending.current ? noteTitleFrom(pending.current) : NOTE_UNTITLED)
      .then(
        ({ id }) => {
          idRef.current = id
          guestRef.current = Boolean(getGuestNote(id))
          setNoteId(id)
          setGuest(guestRef.current)
          latest.current.onCreated?.({ guest: guestRef.current, id })
          return id
        },
        (error: unknown) => {
          creating.current = null
          createFailed.current = true
          throw error
        },
      )
    return creating.current
  }, [])

  const saved = useCallback((id: string, title: string) => {
    if (guestRef.current) updateGuestNote(id, title)
    latest.current.onSaved?.({ guest: guestRef.current, id, title })
  }, [])

  const setRevision = useCallback((next: number | undefined) => {
    // Answers can arrive in another order than the saves
    if (next !== undefined) revision.current = Math.max(next, revision.current ?? 0)
  }, [])

  /** After a save that failed; the document is pending again. */
  const onRefused = useCallback((error: unknown) => {
    if (hasStatus(error, 409)) {
      setStatus('conflict')
    } else if (hasStatus(error, 429)) {
      refused.current = 'limited'
      setStatus('limited')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void latest.current.flush?.(), LIMIT_RETRY_DELAY)
    } else {
      setStatus('error')
    }
  }, [])

  /** Sends what is pending now. Resolves to whether everything is saved. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current)
    const send = async () => {
      while (pending.current) {
        const content = pending.current
        if (isTooLarge(content)) {
          refused.current = 'too-large'
          setStatus('too-large')
          return
        }
        pending.current = null
        refused.current = null
        const title = noteTitleFrom(content)
        setStatus('saving')
        let id: string
        try {
          id = await ensureId()
          setRevision(
            await latest.current.client.saveNote(
              id,
              { content, title },
              { revision: revision.current },
            ),
          )
        } catch (error) {
          // Keep the document: the newest one is sent on retry or with the next change
          pending.current ??= content
          onRefused(error)
          return
        }
        saved(id, title)
        if (!pending.current) setStatus('saved')
      }
    }
    if (!saving.current && pending.current) {
      saving.current = send().finally(() => {
        saving.current = null
      })
    }
    await saving.current
    return pending.current === null
  }, [ensureId, onRefused, saved, setRevision])
  useEffect(() => {
    latest.current.flush = flush
  }, [flush])

  const onChange = useCallback(
    (document: unknown[]) => {
      pending.current = document
      // A new note: create it now, not after the delay, so a quick refresh finds it (the save still waits)
      if (idRef.current === null && !createFailed.current) ensureId().catch(() => {})
      // Too many saves: the one waiting (onRefused) sends the newest document
      if (refused.current === 'limited') return
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), delay)
    },
    [delay, ensureId, flush],
  )

  // Closing or leaving the tab: send what is not saved yet, in a request that outlives the page. Browsers cap such
  // requests at 64 KB; a larger note relies on its last debounced save. A note not created yet cannot be sent this way
  useEffect(() => {
    const sendNow = () => {
      const content = pending.current
      const id = idRef.current
      if (!content || id === null) return
      const data = { content, title: noteTitleFrom(content) }
      if (!fitsKeepalive(data)) return
      pending.current = null
      refused.current = null
      clearTimeout(timer.current)
      // While a save runs its new revision is not known here, so this one goes without
      const started = saving.current ? undefined : revision.current
      revision.current = undefined
      latest.current.client.saveNote(id, data, { keepalive: true, revision: started }).then(
        (next) => {
          setRevision(next)
          saved(id, data.title)
          if (!pending.current) setStatus('saved')
        },
        (error: unknown) => {
          revision.current ??= started
          pending.current ??= content
          onRefused(error)
        },
      )
    }
    const onVisibility = () => document.visibilityState === 'hidden' && sendNow()
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (refused.current && pending.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    window.addEventListener('pagehide', sendNow)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      window.removeEventListener('pagehide', sendNow)
      document.removeEventListener('visibilitychange', onVisibility)
      // Unmounting (e.g. moving to another page of the site): save what is left, whatever its size
      void flush()
    }
  }, [flush, onRefused, saved, setRevision])

  const retry = useCallback(() => void flush(), [flush])

  /** After a conflict: saves this text over the other one. */
  const overwrite = useCallback(() => {
    revision.current = undefined
    void flush()
  }, [flush])

  /** After a conflict: forgets the text not saved. */
  const discard = useCallback(() => {
    pending.current = null
    refused.current = null
    clearTimeout(timer.current)
  }, [])

  return { discard, flush, guest, noteId, onChange, overwrite, retry, status }
}
