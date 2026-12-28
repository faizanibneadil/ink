import {
  ApiError,
  createInkClient,
  getGuestNote,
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
  upgradeGuestNotes,
} = ink

/**
 * What the visitor may do with `note` (`user`: `null` for a guest). `guest`: it is one of this browser's guest notes;
 * `manages`: it is theirs, or they are an admin; `editable`: they may write in it, also because it is shared so.
 */
export const noteAccess = (note: LoadedNote, user: SessionUser | null) => {
  const guest = Boolean(getGuestNote(note.id)) && note.owner === null
  const manages = guest || (user !== null && (user.role === 'admin' || note.owner === user.id))
  const shared = note.visibility === 'link' || note.visibility === 'public'
  return { editable: manages || (shared && note.sharedAccess === 'write'), guest, manages }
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

/** Changes a note's settings (who can see it and write in it, its cover and icon), as its owner, an admin or the guest who made it. */
export const updateNote = async (
  id: string,
  data: {
    cover?: number
    icon?: number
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

/** Uploads a picture to the Media collection, as a logged-in user. */
export const uploadImage = async (image: Blob, { alt, name }: { alt: string; name: string }) => {
  const body = new FormData()
  body.append('_payload', JSON.stringify({ alt }))
  body.append('file', image, name)
  const res = await fetch('/api/media?depth=0', { body, method: 'POST' })
  if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't upload the image"), res.status)
  const { doc } = (await res.json()) as { doc: { id: number; url: string } }
  return doc
}

export const logout = async () => {
  await ink.request('/api/users/logout', { method: 'POST' })
}
