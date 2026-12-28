import {
  ApiError,
  createInkClient,
  getGuestNote,
  getUnsavedNote,
  type InkNote,
  type InkNoteListItem,
  type InkUser,
} from '@ink/editor'

import { NOTE_SECRET_HEADER, type NoteSharedAccess, type NoteVisibility } from '@/constants'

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

export const {
  claimGuestNotes,
  createNote,
  deleteNote,
  getMe,
  getNote,
  listMyNotes,
  syncUnsavedNotes,
  upgradeGuestNotes,
} = ink

/**
 * The note at `/<id>` (getNote), with the text this browser still keeps for `user` instead of the server's
 * (not with `?latest`, the link in NoteChangedDialog).
 */
export const openNote = async (id: string, user: SessionUser | null): Promise<LoadedNote | null> => {
  const note = await getNote(id)
  const latest = new URLSearchParams(window.location.search).has('latest')
  const unsaved = !latest && note && user && getUnsavedNote(user.id, id)
  return unsaved
    ? { ...note, content: unsaved.content, revision: unsaved.revision, unsaved: true }
    : note
}

/**
 * What the visitor may do with `note` (`user`: `null` for a guest). `guest`: it is one of this browser's guest notes;
 * `manages`: it is theirs, or they are an admin; `editable`: they may write in it, also because it is shared so.
 */
export const noteAccess = (note: LoadedNote, user: SessionUser | null) => {
  const guest = Boolean(getGuestNote(note.id)) && note.owner === null
  const manages = guest || (user !== null && (user.role === 'admin' || note.owner === user.id))
  return { editable: manages || (note.visibility === 'link' && note.sharedAccess === 'write'), guest, manages }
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

/** Logs in with a username and password; Payload sets the `payload-token` cookie. Resolves to the user's id. */
export const login = async (username: string, password: string): Promise<number> => {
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
  return ((await res.json()) as { user: SessionUser }).user.id
}

/** Changes a note's settings (who can see it and write in it), as its owner, an admin or the guest who made it. */
export const updateNote = async (
  id: string,
  data: {
    sharedAccess?: NoteSharedAccess
    visibility?: NoteVisibility
  },
) => {
  const guest = getGuestNote(id)
  const res = await ink.request(`/api/notes/${id}?depth=0`, {
    body: JSON.stringify(data),
    headers: guest && { [NOTE_SECRET_HEADER]: guest.secret },
    method: 'PATCH',
  })
  if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't save"), res.status)
}

/** Ends the login on the server (its session is deleted there) and clears the cookie. Throws when it is not ended. */
export const logout = async () => {
  const res = await ink.request('/api/users/logout', { method: 'POST' })
  // 400: nobody is logged in any more
  if (!res.ok && res.status !== 400) throw new ApiError("Couldn't log out", res.status)
}
