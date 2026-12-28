import { GUEST_NOTES_STORAGE_KEY, OLD_GUEST_NOTES_STORAGE_KEY } from './constants'

/**
 * The guest notes made in this browser, kept in localStorage under GUEST_NOTES_STORAGE_KEY: each note's id, its
 * secret (sent back once by `POST /api/notes`, the only way to open the note again) and its title, so the
 * sidebar lists them without a request per note. Browser only. Every read and write is in try/catch (storage may be blocked or
 * full); a stored value that is not a valid list reads as empty.
 *
 * Only client.ts sends a secret anywhere, and only in the `x-ink-note-secret` header.
 */

export type GuestNote = {
  createdAt: string
  id: string
  secret: string
  title: string
  /** The user whose login ended before they made it: only they claim it. Unset for a visitor's. */
  userId?: number
}

/** Fired on `window` when this tab changes the list (the `storage` event only reaches other tabs). */
export const GUEST_NOTES_EVENT = 'ink-guest-notes-change'

const EMPTY: GuestNote[] = []

const isGuestNote = (value: unknown): value is GuestNote => {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return (
    typeof entry.id === 'string' &&
    typeof entry.secret === 'string' &&
    typeof entry.title === 'string' &&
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

export const getGuestNote = (id: string): GuestNote | undefined =>
  listGuestNotes().find((note) => note.id === id)

export const addGuestNote = (entry: GuestNote) =>
  write([...listGuestNotes().filter((note) => note.id !== entry.id), entry])

/** Updates a stored guest note's title (nothing is written when it is unchanged). */
export const updateGuestNote = (id: string, title: string) => {
  const notes = listGuestNotes()
  if (!notes.some((note) => note.id === id && note.title !== title)) return
  write(notes.map((note) => (note.id === id ? { ...note, title } : note)))
}

export const removeGuestNotes = (ids: string[]) => {
  const notes = listGuestNotes()
  const kept = notes.filter((note) => !ids.includes(note.id))
  if (kept.length !== notes.length) write(kept)
}

type OldGuestNote = Omit<GuestNote, 'id'>

/** The guest notes stored when note ids were numbers. */
export const listOldGuestNotes = (): OldGuestNote[] => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(OLD_GUEST_NOTES_STORAGE_KEY) ?? '[]')
    // The old id is of no use any more: '' stands in for it in the check
    return Array.isArray(value) ? value.filter((entry) => isGuestNote({ ...entry, id: '' })) : []
  } catch {
    return []
  }
}

/** Takes one note off the old list, once it is in the new one (or gone from the server). */
export const removeOldGuestNote = (secret: string) => {
  const kept = listOldGuestNotes().filter((note) => note.secret !== secret)
  try {
    if (kept.length) localStorage.setItem(OLD_GUEST_NOTES_STORAGE_KEY, JSON.stringify(kept))
    else localStorage.removeItem(OLD_GUEST_NOTES_STORAGE_KEY)
  } catch {
    // Storage blocked or full: tried again on the next load
  }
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
