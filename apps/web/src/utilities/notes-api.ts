import {
  ApiError,
  createInkClient,
  getGuestNote,
  type InkNote,
  type InkNoteListItem,
  type InkUser,
} from '@ink/editor'

/*
 * The website's calls to Payload's REST API: @ink/editor's Ink client on the same origin (so the `payload-token` cookie
 * goes along by itself), plus the website's own login and logout. Browser only.
 */

export const ink = createInkClient({ baseUrl: '' })

export { ApiError, fitsKeepalive, KEEPALIVE_MAX_BYTES } from '@ink/editor'

/** What the website needs of the logged-in user. */
export type SessionUser = InkUser

/** A note as the note page uses it. */
export type LoadedNote = InkNote

/** A note in the sidebar's list. */
export type NoteListItem = InkNoteListItem

export const { claimGuestNotes, createNote, getMe, getNote, getNoteBySlug, listMyNotes, saveNote } =
  ink

/** Whether `note` is one of this browser's guest notes, and whether the visitor may edit it (`user`: `null` for a guest). */
export const noteAccess = (note: LoadedNote, user: SessionUser | null) => {
  const guest = Boolean(getGuestNote(note.id)) && note.owner === null
  return {
    editable: guest || (user !== null && (user.role === 'admin' || note.owner === user.id)),
    guest,
  }
}

/** Payload's error message from a response body, if it has one. */
const errorMessage = async (res: Response, fallback: string) => {
  try {
    const body = (await res.json()) as { errors?: { message?: string }[]; message?: string }
    return body.errors?.[0]?.message || body.message || fallback
  } catch {
    return fallback
  }
}

/** Logs in with a username and password; Payload sets the `payload-token` cookie. */
export const login = async (username: string, password: string) => {
  const res = await ink.request('/api/users/login', {
    body: JSON.stringify({ password, username }),
    method: 'POST',
  })
  if (!res.ok) {
    throw new ApiError(
      res.status === 401
        ? 'The username or password is incorrect.'
        : await errorMessage(res, "Couldn't log in"),
      res.status,
    )
  }
}

export const logout = async () => {
  await ink.request('/api/users/logout', { method: 'POST' })
}
