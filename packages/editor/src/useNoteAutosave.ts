'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { InkClient } from './client'
import { ApiError, fitsKeepalive } from './client'
import { NOTE_UNTITLED } from './constants'
import { getGuestNote, updateGuestNote } from './guest-notes'
import { noteTitleFrom } from './note-title'
import { keepUnsavedNote, removeUnsavedNote } from './unsaved-notes'

/**
 * Where a note's saving stands. `conflict`: its text was changed somewhere else since it was loaded here. `signed-out`:
 * the user's login has ended, and the text is kept in this browser until they log in again.
 */
export type SaveStatus = 'conflict' | 'error' | 'saved' | 'saving' | 'signed-out'

/** How long after the last change a note is saved (ms). */
export const SAVE_DELAY = 1000

const isConflict = (error: unknown) => error instanceof ApiError && error.status === 409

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
   * browser, a logged-in user's in their account), with the edited document. `unsaved`: its `content` is text kept in
   * this browser, to be saved now.
   */
  note: { content?: unknown; id: string; revision?: number | null; unsaved?: boolean } | null
  /** Called once the note is created (only for `note: null`). */
  onCreated?: (note: { guest: boolean; id: string }) => void
  /** Called after every save, with the note's id and title. */
  onSaved?: (note: SavedNote) => void
  /** The logged-in user: with it, text refused because their login has ended is kept in this browser (unsaved-notes.ts). */
  userId?: number
}

/**
 * Saves a note as it is edited: about `delay` after the last change, one request at a time (a change made while a save
 * runs is sent when it ends), and once more when the tab is closed or hidden or the component unmounts. A failed save
 * keeps the document and sets `status` to `'error'`; `retry()` or the next change tries again. A note not created yet
 * is created by its first change. A save never replaces text written somewhere else since the note was loaded: `status`
 * is then `'conflict'`, and nothing more is sent until `overwrite()` (save this text over it) or `discard()` (drop it,
 * before loading the note again). The title is the document's first line (noteTitleFrom).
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
  userId,
}: NoteAutosaveOptions) => {
  const [status, setStatus] = useState<SaveStatus | null>(null)
  // The note's id and whether it is one of this browser's guest notes: unknown for a new note until created
  const [noteId, setNoteId] = useState<string | null>(note?.id ?? null)
  const [guest, setGuest] = useState(guestAtStart)
  const idRef = useRef<string | null>(note?.id ?? null)
  const guestRef = useRef(guestAtStart)
  const creating = useRef<Promise<string> | null>(null)
  // The newest document not sent yet; `null` when everything is saved or on its way
  const pending = useRef(note?.unsaved ? (note.content as unknown[]) : null)
  // Whether this browser keeps text of this note (unsaved-notes.ts)
  const kept = useRef(Boolean(note?.unsaved))
  // The revision the document started from; `undefined` after overwrite(): the next save replaces what is there
  const revision = useRef<number | undefined>(note?.revision ?? 0)
  // The document sent last, whether or not its answer came
  const lastSent = useRef<unknown[] | undefined>(undefined)
  // The other text is not replaced until the person says so
  const conflict = useRef(false)
  // The save going on, until everything pending is sent
  const saving = useRef<Promise<void> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // The latest callbacks and client, without restarting the effects below when the caller passes new ones
  const latest = useRef({ client, onCreated, onSaved, userId })
  useEffect(() => {
    latest.current = { client, onCreated, onSaved, userId }
  })

  /** The note's id, creating the note first for a new note (once, however many changes ask). */
  const ensureId = useCallback(async (): Promise<string> => {
    if (idRef.current !== null) return idRef.current
    creating.current ??= latest.current.client
      .createNote(pending.current ? noteTitleFrom(pending.current) : NOTE_UNTITLED, {
        userId: latest.current.userId,
      })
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
          throw error
        },
      )
    return creating.current
  }, [])

  /** Keeps the text not saved yet in this browser, for this user's next login. Resolves to whether it is kept. */
  const keep = useCallback((): boolean => {
    const { userId } = latest.current
    if (!pending.current || idRef.current === null || userId === undefined || guestRef.current) return false
    kept.current = keepUnsavedNote({
      content: pending.current,
      id: idRef.current,
      revision: revision.current ?? -1,
      userId,
    })
    return kept.current
  }, [])

  const forgetKept = useCallback(() => {
    const { userId } = latest.current
    if (!kept.current || idRef.current === null || userId === undefined) return
    removeUnsavedNote(userId, idRef.current)
    kept.current = false
  }, [])

  /** After a refused save: keeps the text when that is because the user is not logged in any more. */
  const onRefused = useCallback(
    async (error: unknown) => {
      const { client, userId } = latest.current
      if (isConflict(error)) {
        conflict.current = true
        // Text kept before stays as new as the editor's
        if (kept.current) keep()
        return setStatus('conflict')
      }
      // Payload also answers 403 and 404 for a note deleted meanwhile, so ask who is logged in
      const refused = error instanceof ApiError && [401, 403, 404].includes(error.status)
      const ended =
        refused &&
        userId !== undefined &&
        (await client.getMe().then(
          (user) => user?.id !== userId,
          () => false,
        ))
      const stored = (ended || kept.current) && keep()
      setStatus(ended && stored ? 'signed-out' : 'error')
    },
    [keep],
  )

  const saved = useCallback((id: string, title: string) => {
    // Newer text waiting is still only here
    if (!pending.current) forgetKept()
    if (guestRef.current) updateGuestNote(id, title)
    latest.current.onSaved?.({ guest: guestRef.current, id, title })
  }, [forgetKept])

  const setRevision = useCallback((next: number | undefined) => {
    // Answers can arrive in another order than the saves
    if (next !== undefined) revision.current = Math.max(next, revision.current ?? 0)
  }, [])

  /** Sends what is pending now. Resolves to whether everything is saved. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current)
    if (conflict.current) return false
    const send = async () => {
      while (pending.current) {
        const content = pending.current
        pending.current = null
        const title = noteTitleFrom(content)
        setStatus('saving')
        let id: string
        try {
          id = await ensureId()
          const options = { lastSent: lastSent.current, revision: revision.current }
          lastSent.current = content
          setRevision(await latest.current.client.saveNote(id, { content, title }, options))
        } catch (error) {
          // Refused because the tab sent newer text as it was hidden (sendNow): that one is saved
          if (isConflict(error) && lastSent.current !== content) return
          // Keep the document: the newest one is sent on retry or with the next change
          pending.current ??= content
          await onRefused(error)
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

  const onChange = useCallback(
    (document: unknown[]) => {
      pending.current = document
      // A new note: create it now, not after the delay, so a quick refresh finds it (the save still waits)
      if (idRef.current === null) ensureId().catch(() => {})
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
      if (!content || id === null || conflict.current) return
      // The answer may come after the page is gone
      if (kept.current) keep()
      const data = { content, title: noteTitleFrom(content) }
      if (!fitsKeepalive(data)) return
      pending.current = null
      clearTimeout(timer.current)
      const options = { keepalive: true, lastSent: lastSent.current, revision: revision.current }
      lastSent.current = content
      latest.current.client.saveNote(id, data, options).then(
        (next) => {
          setRevision(next)
          saved(id, data.title)
        },
        (error: unknown) => {
          if (isConflict(error) && lastSent.current !== content) return
          pending.current ??= content
          void onRefused(error)
        },
      )
    }
    const onVisibility = () => document.visibilityState === 'hidden' && sendNow()
    // Text that waits for the person's choice is not sent: ask before the tab closes with it
    const askFirst = (event: BeforeUnloadEvent) => {
      if (conflict.current && pending.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', askFirst)
    window.addEventListener('pagehide', sendNow)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('beforeunload', askFirst)
      window.removeEventListener('pagehide', sendNow)
      document.removeEventListener('visibilitychange', onVisibility)
      // Unmounting (e.g. moving to another page of the site): save what is left, whatever its size
      void flush()
    }
  }, [flush, keep, onRefused, saved, setRevision])

  // Text kept in this browser: save it now, or find out that the note was changed since
  useEffect(() => {
    if (pending.current) void flush()
  }, [flush])

  const retry = useCallback(() => void flush(), [flush])

  /** After a conflict: saves this text over the other one. */
  const overwrite = useCallback(() => {
    conflict.current = false
    revision.current = undefined
    void flush()
  }, [flush])

  /** After a conflict: forgets the text not saved. */
  const discard = useCallback(() => {
    conflict.current = false
    pending.current = null
    clearTimeout(timer.current)
    forgetKept()
  }, [forgetKept])

  return { discard, flush, guest, keep, noteId, onChange, overwrite, retry, status }
}
