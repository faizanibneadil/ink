import { GUEST_NOTES_STORAGE_KEY } from '@/constants'

/**
 * The guest notes made in this browser, kept in localStorage under GUEST_NOTES_STORAGE_KEY: each note's id, its
 * secret (sent back once by `POST /api/notes`, the only way to open the note again), its title and its slug (the note
 * is at `/<slug>`), so the sidebar lists them without a request per note. Notes stored before slugs were kept have
 * none until the sidebar looks them up. Browser only. Every read and write is in try/catch (storage may be blocked or
 * full); a stored value that is not a valid list reads as empty.
 *
 * Only src/utilities/notes-api.ts sends a secret anywhere, and only in the `x-ink-note-secret` header.
 */

export type GuestNote = {
  createdAt: string
  id: number
  secret: string
  slug?: string
  title: string
}

/** Fired on `window` when this tab changes the list (the `storage` event only reaches other tabs). */
export const GUEST_NOTES_EVENT = 'ink-guest-notes-change'

const EMPTY: GuestNote[] = []

const isGuestNote = (value: unknown): value is GuestNote => {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return (
    typeof entry.id === 'number' &&
    Number.isSafeInteger(entry.id) &&
    typeof entry.secret === 'string' &&
    typeof entry.title === 'string' &&
    (entry.slug === undefined || typeof entry.slug === 'string') &&
    typeof entry.createdAt === 'string'
  )
}

const readRaw = (): string | null => {
  try {
    return localStorage.getItem(GUEST_NOTES_STORAGE_KEY)
  } catch {
    return null
  }
}

const parse = (raw: string | null): GuestNote[] => {
  if (!raw) return EMPTY
  try {
    const value: unknown = JSON.parse(raw)
    return Array.isArray(value) ? value.filter(isGuestNote) : EMPTY
  } catch {
    return EMPTY
  }
}

// The last list read, kept while the stored text is the same: useSyncExternalStore needs the same array back
let cachedRaw: string | null | undefined
let cached: GuestNote[] = EMPTY

/** Every guest note stored in this browser, in the order they were added. */
export const listGuestNotes = (): GuestNote[] => {
  if (typeof window === 'undefined') return EMPTY
  const raw = readRaw()
  if (raw !== cachedRaw) {
    cachedRaw = raw
    cached = parse(raw)
  }
  return cached
}

/** The list on the server: there is no localStorage there. */
export const listGuestNotesOnServer = (): GuestNote[] => EMPTY

const write = (notes: GuestNote[]) => {
  try {
    if (notes.length) localStorage.setItem(GUEST_NOTES_STORAGE_KEY, JSON.stringify(notes))
    else localStorage.removeItem(GUEST_NOTES_STORAGE_KEY)
  } catch {
    // Storage blocked or full: the list stays as it was
  }
  window.dispatchEvent(new Event(GUEST_NOTES_EVENT))
}

export const getGuestNote = (id: number): GuestNote | undefined =>
  listGuestNotes().find((note) => note.id === id)

export const addGuestNote = (entry: GuestNote) =>
  write([...listGuestNotes().filter((note) => note.id !== entry.id), entry])

export const getGuestNoteBySlug = (slug: string): GuestNote | undefined =>
  listGuestNotes().find((note) => note.slug === slug)

/** Updates a stored guest note's title and/or slug (nothing is written when they are unchanged). */
export const updateGuestNote = (id: number, changes: { slug?: string; title?: string }) => {
  const notes = listGuestNotes()
  const changed = (note: GuestNote) =>
    (changes.title !== undefined && note.title !== changes.title) ||
    (changes.slug !== undefined && note.slug !== changes.slug)
  if (!notes.some((note) => note.id === id && changed(note))) return
  write(notes.map((note) => (note.id === id ? { ...note, ...changes } : note)))
}

export const removeGuestNotes = (ids: number[]) => {
  const notes = listGuestNotes()
  const kept = notes.filter((note) => !ids.includes(note.id))
  if (kept.length !== notes.length) write(kept)
}

/** Calls `onChange` when the list changes, in this tab or another one. For useSyncExternalStore. */
export const subscribeToGuestNotes = (onChange: () => void) => {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === GUEST_NOTES_STORAGE_KEY) onChange()
  }
  window.addEventListener(GUEST_NOTES_EVENT, onChange)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(GUEST_NOTES_EVENT, onChange)
    window.removeEventListener('storage', onStorage)
  }
}
