import { UNSAVED_NOTES_STORAGE_PREFIX } from './constants'

/**
 * Text a logged-in user wrote that Ink did not save because their login had ended, kept in localStorage until that same
 * user logs in again (`syncUnsavedNotes` in client.ts). One entry per user and note, so another user of this browser
 * never gets it and tabs don't write over each other's notes. Browser only; storage may be blocked or full.
 */
export type UnsavedNote = {
  content: unknown[]
  id: string
  /** The revision the text started from; -1 when not known, which the server takes for "changed since". */
  revision: number
  userId: number
}

const keyOf = (userId: number, id: string) => `${UNSAVED_NOTES_STORAGE_PREFIX}${userId}:${id}`

/** Whether the text is stored now. */
export const keepUnsavedNote = (note: UnsavedNote): boolean => {
  try {
    localStorage.setItem(keyOf(note.userId, note.id), JSON.stringify(note))
    return true
  } catch {
    return false
  }
}

export const getUnsavedNote = (userId: number, id: string): UnsavedNote | null => {
  try {
    const note = JSON.parse(localStorage.getItem(keyOf(userId, id)) ?? 'null') as UnsavedNote | null
    return note && Array.isArray(note.content) && typeof note.revision === 'number' ? note : null
  } catch {
    return null
  }
}

export const removeUnsavedNote = (userId: number, id: string) => {
  try {
    localStorage.removeItem(keyOf(userId, id))
  } catch {
    // Storage blocked: nothing was kept either
  }
}

const storedKeys = () => {
  try {
    return Object.keys(localStorage).filter((key) => key.startsWith(UNSAVED_NOTES_STORAGE_PREFIX))
  } catch {
    return []
  }
}

/** The notes with text kept for this user. */
export const listUnsavedNotes = (userId: number): UnsavedNote[] =>
  storedKeys()
    .filter((key) => key.startsWith(keyOf(userId, '')))
    .flatMap((key) => getUnsavedNote(userId, key.slice(keyOf(userId, '').length)) ?? [])

/** Whether some user's text is kept for this note: a visitor who is not logged in is told to log in. */
export const hasUnsavedNote = (id: string) => storedKeys().some((key) => key.endsWith(`:${id}`))
