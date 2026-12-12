import { NOTE_CLAIM_MAX, NOTE_SECRET_HEADER, NOTE_UNTITLED } from '@/constants'
import type { Note, User } from '@/payload-types'

import {
  addGuestNote,
  getGuestNote,
  getGuestNoteBySlug,
  listGuestNotes,
  removeGuestNotes,
} from './guest-notes'

/*
 * The website's calls to Payload's REST API (same origin, so the `payload-token` cookie goes along by itself).
 * This is the only module that sends a guest note's secret: in the `x-ink-note-secret` header of requests for that
 * note, never in a URL. Browser only.
 */

/** What the website needs of the logged-in user. */
export type SessionUser = Pick<User, 'id' | 'role' | 'username'>

/** A note as the note page uses it. */
export type LoadedNote = Pick<Note, 'content' | 'id' | 'slug' | 'title'> & { owner: number | null }

/** A note in the sidebar's list. */
export type NoteListItem = { id: number; slug: string; title: string }

/** A request the server refused or that did not reach it; `status` is 0 for a network error. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** The secret header for a guest note stored in this browser; none for any other note. */
const noteHeaders = (id: number): Record<string, string> => {
  const guest = getGuestNote(id)
  return guest ? { [NOTE_SECRET_HEADER]: guest.secret } : {}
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

const request = async (url: string, init: RequestInit = {}) => {
  const headers = new Headers(init.headers)
  if (init.body !== undefined) headers.set('Content-Type', 'application/json')
  try {
    return await fetch(url, { ...init, headers })
  } catch {
    throw new ApiError('Network error', 0)
  }
}

const idOf = (value: unknown): number | null =>
  typeof value === 'number'
    ? value
    : value && typeof value === 'object' && 'id' in value
      ? Number(value.id)
      : null

/**
 * Creates a note with `title` (its slug is made from it on the server). A guest's note is stored in this browser with
 * its secret (the only time the server sends it); a logged-in user's note belongs to them and nothing is stored.
 */
export const createNote = async (
  title: string = NOTE_UNTITLED,
): Promise<{ id: number; slug: string }> => {
  const res = await request('/api/notes?depth=0', {
    body: JSON.stringify({ title }),
    method: 'POST',
  })
  if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't create a note"), res.status)
  const { doc } = (await res.json()) as { doc: Note & { secret?: string } }
  if (typeof doc.secret === 'string') {
    addGuestNote({
      createdAt: doc.createdAt,
      id: doc.id,
      secret: doc.secret,
      slug: doc.slug,
      title: doc.title || NOTE_UNTITLED,
    })
  }
  return { id: doc.id, slug: doc.slug }
}

const loaded = (note: Note): LoadedNote => ({
  content: note.content,
  id: note.id,
  owner: idOf(note.owner),
  slug: note.slug,
  title: note.title,
})

/** A note, or `null` when it does not exist or may not be read (a guest note without its secret). */
export const getNote = async (id: number): Promise<LoadedNote | null> => {
  const res = await request(`/api/notes/${id}?depth=0`, { headers: noteHeaders(id) })
  if (res.status === 404 || res.status === 403) return null
  if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't load the note"), res.status)
  return loaded((await res.json()) as Note)
}

/**
 * The note at `/<slug>`, or `null` when there is none the visitor may read. One of this browser's guest notes is
 * loaded by its id, with its secret; any other note is looked up by slug.
 */
export const getNoteBySlug = async (slug: string): Promise<LoadedNote | null> => {
  const guest = getGuestNoteBySlug(slug)
  if (guest) {
    const note = await getNote(guest.id)
    if (note) return note
  }
  const params = new URLSearchParams({ depth: '0', limit: '1', 'where[slug][equals]': slug })
  const res = await request(`/api/notes?${params}`)
  if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't load the note"), res.status)
  const { docs } = (await res.json()) as { docs: Note[] }
  return docs[0] ? loaded(docs[0]) : null
}

/**
 * Saves a note's content and title; resolves to the note's slug, which follows the title. `keepalive` lets the request
 * finish after the tab closes (browsers cap such bodies at 64 KB: check with `fitsKeepalive` first).
 */
export const saveNote = async (
  id: number,
  data: { content: unknown; title: string },
  { keepalive = false }: { keepalive?: boolean } = {},
) => {
  const res = await request(`/api/notes/${id}?depth=0`, {
    body: JSON.stringify(data),
    headers: noteHeaders(id),
    keepalive,
    method: 'PATCH',
  })
  if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't save"), res.status)
  try {
    const { doc } = (await res.json()) as { doc?: Pick<Note, 'slug'> }
    return typeof doc?.slug === 'string' ? doc.slug : null
  } catch {
    return null
  }
}

/** Browsers refuse a `keepalive` request whose body is over 64 KB. */
export const KEEPALIVE_MAX_BYTES = 64 * 1024

export const fitsKeepalive = (data: unknown) =>
  new TextEncoder().encode(JSON.stringify(data)).byteLength < KEEPALIVE_MAX_BYTES

/** The logged-in user's own notes, last changed first. */
export const listMyNotes = async (userId: number): Promise<NoteListItem[]> => {
  const params = new URLSearchParams({
    depth: '0',
    limit: '100',
    'select[slug]': 'true',
    'select[title]': 'true',
    sort: '-updatedAt',
    'where[owner][equals]': String(userId),
  })
  const res = await request(`/api/notes?${params}`)
  if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't load your notes"), res.status)
  const { docs } = (await res.json()) as { docs: Pick<Note, 'id' | 'slug' | 'title'>[] }
  return docs.map((doc) => ({ id: doc.id, slug: doc.slug, title: doc.title || NOTE_UNTITLED }))
}

/**
 * Moves every guest note stored in this browser into the logged-in user's account (`POST /api/notes/claim`, at most
 * NOTE_CLAIM_MAX per request). Claimed and failed notes leave the list; on a network error or any other answer the
 * rest stay for the next try.
 */
export const claimGuestNotes = async () => {
  const notes = listGuestNotes()
  for (let start = 0; start < notes.length; start += NOTE_CLAIM_MAX) {
    const batch = notes.slice(start, start + NOTE_CLAIM_MAX)
    const res = await request('/api/notes/claim', {
      body: JSON.stringify({ notes: batch.map(({ id, secret }) => ({ id, secret })) }),
      method: 'POST',
    })
    if (res.status !== 200) return
    const { claimed = [], failed = [] } = (await res.json()) as {
      claimed?: number[]
      failed?: number[]
    }
    removeGuestNotes([...claimed, ...failed])
  }
}

/** The logged-in user, or `null` for a guest. */
export const getMe = async (): Promise<SessionUser | null> => {
  const res = await request('/api/users/me?depth=0')
  if (!res.ok) return null
  const { user } = (await res.json()) as { user: User | null }
  return user ? { id: user.id, role: user.role, username: user.username } : null
}

/** Logs in with a username and password; Payload sets the `payload-token` cookie. */
export const login = async (username: string, password: string) => {
  const res = await request('/api/users/login', {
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
  await request('/api/users/logout', { method: 'POST' })
}
