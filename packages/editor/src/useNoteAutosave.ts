'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { InkClient } from './client'
import { fitsKeepalive } from './client'
import { NOTE_UNTITLED } from './constants'
import { getGuestNote, updateGuestNote } from './guest-notes'
import { noteTitleFrom } from './note-title'

/** Where a note's saving stands: shown next to its title. */
export type SaveStatus = 'error' | 'saved' | 'saving'

/** How long after the last change a note is saved (ms). */
export const SAVE_DELAY = 1000

/** A saved note, as `onSaved` gets it. */
export type SavedNote = { guest: boolean; id: number; slug: string | null; title: string }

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
  note: { id: number; slug: string } | null
  /** Called once the note is created (only for `note: null`). */
  onCreated?: (note: { guest: boolean; id: number; slug: string }) => void
  /** Called after every save, with the note's slug (which follows its title) and title. */
  onSaved?: (note: SavedNote) => void
}

/**
 * Saves a note as it is edited: about `delay` after the last change, one request at a time (a change made while a save
 * runs is sent when it ends), and once more when the tab is closed or hidden or the component unmounts. A failed save
 * keeps the document and sets `status` to `'error'`; `retry()` or the next change tries again. A note not created yet
 * is created by its first change. The title is the document's first line (noteTitleFrom).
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
  const [noteId, setNoteId] = useState<number | null>(note?.id ?? null)
  const [guest, setGuest] = useState(guestAtStart)
  const idRef = useRef<number | null>(note?.id ?? null)
  const guestRef = useRef(guestAtStart)
  const slugRef = useRef<string | null>(note?.slug ?? null)
  const creating = useRef<Promise<number> | null>(null)
  // The newest document not sent yet; `null` when everything is saved or on its way
  const pending = useRef<unknown[] | null>(null)
  // The save going on, until everything pending is sent
  const saving = useRef<Promise<void> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // The latest callbacks and client, without restarting the effects below when the caller passes new ones
  const latest = useRef({ client, onCreated, onSaved })
  useEffect(() => {
    latest.current = { client, onCreated, onSaved }
  })

  /** The note's id, creating the note first for a new note (once, however many changes ask). */
  const ensureId = useCallback(async (): Promise<number> => {
    if (idRef.current !== null) return idRef.current
    creating.current ??= latest.current.client
      .createNote(pending.current ? noteTitleFrom(pending.current) : NOTE_UNTITLED)
      .then(
        ({ id, slug }) => {
          idRef.current = id
          slugRef.current = slug
          guestRef.current = Boolean(getGuestNote(id))
          setNoteId(id)
          setGuest(guestRef.current)
          latest.current.onCreated?.({ guest: guestRef.current, id, slug })
          return id
        },
        (error: unknown) => {
          creating.current = null
          throw error
        },
      )
    return creating.current
  }, [])

  const saved = useCallback((id: number, title: string, savedSlug: string | null) => {
    const slug = savedSlug ?? slugRef.current
    slugRef.current = slug
    if (guestRef.current) updateGuestNote(id, { slug: slug ?? undefined, title })
    latest.current.onSaved?.({ guest: guestRef.current, id, slug, title })
  }, [])

  /** Sends what is pending now. Resolves to whether everything is saved. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current)
    const send = async () => {
      while (pending.current) {
        const content = pending.current
        pending.current = null
        const title = noteTitleFrom(content)
        setStatus('saving')
        let id: number
        let slug: string | null
        try {
          id = await ensureId()
          slug = await latest.current.client.saveNote(id, { content, title })
        } catch {
          // Keep the document: the newest one is sent on retry or with the next change
          pending.current ??= content
          setStatus('error')
          return
        }
        saved(id, title, slug)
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
  }, [ensureId, saved])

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
      if (!content || id === null) return
      const data = { content, title: noteTitleFrom(content) }
      if (!fitsKeepalive(data)) return
      pending.current = null
      clearTimeout(timer.current)
      latest.current.client.saveNote(id, data, { keepalive: true }).then(
        (slug) => saved(id, data.title, slug),
        () => {
          pending.current ??= content
        },
      )
    }
    const onVisibility = () => document.visibilityState === 'hidden' && sendNow()
    window.addEventListener('pagehide', sendNow)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', sendNow)
      document.removeEventListener('visibilitychange', onVisibility)
      // Unmounting (e.g. moving to another page of the site): save what is left
      sendNow()
      clearTimeout(timer.current)
    }
  }, [saved])

  const retry = useCallback(() => void flush(), [flush])

  return { flush, guest, noteId, onChange, retry, status }
}
