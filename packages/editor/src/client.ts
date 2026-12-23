import { INK_URL, NOTE_CLAIM_MAX, NOTE_SECRET_HEADER, NOTE_UNTITLED } from './constants'
import {
  addGuestNote,
  getGuestNote,
  getGuestNoteBySlug,
  listGuestNotes,
  removeGuestNotes,
  updateGuestNote,
} from './guest-notes'

/*
 * Calls to Ink's REST API (Payload's, at `<baseUrl>/api`). This is the only module that sends a guest note's secret:
 * in the `x-ink-note-secret` header of requests for that note, never in a URL. Browser only.
 */

/** A note as the editor uses it. `owner` is the owning user's id, `null` for a guest note. */
export type InkNote = {
  content?: unknown
  /** The address of the note's cover picture. Only set by `getNoteBySlug`, like `icon`. */
  cover?: string | null
  /** How far down the cover its middle is shown (percent). */
  coverPosition?: number | null
  icon?: string | null
  id: number
  owner: number | null
  slug: string
  title?: string | null
  /** Who may open the note: its owner, anyone with its link, or everyone. */
  visibility?: 'link' | 'private' | 'public' | null
}

/** A note in a list of notes. */
export type InkNoteListItem = { id: number; slug: string; title: string }

/** What the editor needs of the logged-in user. */
export type InkUser = { id: number; role?: string; username?: string }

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

export type InkClientOptions = {
  /**
   * The Ink site the notes are on, e.g. `https://ink.devslix.com` (the default). `''` for the same origin (the Ink
   * app itself). Another site's origin must be allowed by Ink's `CORS_ORIGINS`.
   */
  baseUrl?: string
  /**
   * `fetch`'s `credentials`. The default, `same-origin`, sends Ink's login cookie only on Ink itself; another site
   * signs in with `headers` (an API key) or makes guest notes.
   */
  credentials?: RequestCredentials
  /**
   * Headers sent with every request, e.g. `{ Authorization: 'users API-Key <key>' }` to create notes in that Ink
   * user's account. Keep an API key on a server: send the requests through your own backend (`baseUrl`) rather than
   * putting a key in a browser.
   */
  headers?: Record<string, string>
}

/** Browsers refuse a `keepalive` request whose body is over 64 KB. */
export const KEEPALIVE_MAX_BYTES = 64 * 1024

export const fitsKeepalive = (data: unknown) =>
  new TextEncoder().encode(JSON.stringify(data)).byteLength < KEEPALIVE_MAX_BYTES

/** Payload's error message from a response body, if it has one. */
const errorMessage = async (res: Response, fallback: string) => {
  try {
    const body = (await res.json()) as { errors?: { message?: string }[]; message?: string }
    return body.errors?.[0]?.message || body.message || fallback
  } catch {
    return fallback
  }
}

const idOf = (value: unknown): number | null =>
  typeof value === 'number'
    ? value
    : value && typeof value === 'object' && 'id' in value
      ? Number(value.id)
      : null

type RawNote = {
  content?: unknown
  cover?: unknown
  coverPosition?: number | null
  createdAt: string
  icon?: unknown
  id: number
  owner?: unknown
  secret?: string
  slug: string
  title?: string | null
  visibility?: InkNote['visibility']
}

const urlOf = (value: unknown): string | null =>
  value && typeof value === 'object' && 'url' in value && typeof value.url === 'string'
    ? value.url
    : null

const loaded = (note: RawNote): InkNote => ({
  content: note.content,
  cover: urlOf(note.cover),
  coverPosition: note.coverPosition,
  icon: urlOf(note.icon),
  id: note.id,
  owner: idOf(note.owner),
  slug: note.slug,
  title: note.title,
  visibility: note.visibility,
})

/** The secret header for a guest note stored in this browser; none for any other note. */
const noteHeaders = (id: number): Record<string, string> => {
  const guest = getGuestNote(id)
  return guest ? { [NOTE_SECRET_HEADER]: guest.secret } : {}
}

/**
 * A client for one Ink site. Notes made by a guest (no login, no API key) are stored in this browser with their secret
 * (guest-notes.ts) and can be claimed into an account later; a logged-in user's notes belong to them.
 */
export const createInkClient = ({
  baseUrl = INK_URL,
  credentials = 'same-origin',
  headers: extraHeaders = {},
}: InkClientOptions = {}) => {
  const root = baseUrl.replace(/\/+$/, '')

  const request = async (path: string, init: RequestInit = {}) => {
    const headers = new Headers({ ...extraHeaders })
    new Headers(init.headers).forEach((value, key) => headers.set(key, value))
    if (init.body !== undefined) headers.set('Content-Type', 'application/json')
    try {
      return await fetch(`${root}${path}`, { credentials, ...init, headers })
    } catch {
      throw new ApiError('Network error', 0)
    }
  }

  /** A note, or `null` when it does not exist or may not be read by its id (only its owner or everyone may). */
  const getNote = async (id: number): Promise<InkNote | null> => {
    const res = await request(`/api/notes/${id}?depth=0`, { headers: noteHeaders(id) })
    if (res.status === 404 || res.status === 403) return null
    if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't load the note"), res.status)
    const note = loaded((await res.json()) as RawNote)
    // A save sent as the page closed can give the note a slug this browser never heard of: without it the note's own
    // address would not find its secret (getNoteBySlug). Nothing is stored for a note that is not a guest's here
    updateGuestNote(id, { slug: note.slug, title: note.title || NOTE_UNTITLED })
    return note
  }

  return {
    baseUrl: root,

    /** Calls the API at `path` (e.g. `/api/users/me`) with the client's headers and credentials. */
    request,

    /**
     * Creates a note with `title` (its slug is made from it on the server). A guest's note is stored in this browser
     * with its secret (the only time the server sends it); a logged-in user's note belongs to them.
     */
    createNote: async (title: string = NOTE_UNTITLED): Promise<{ id: number; slug: string }> => {
      const res = await request('/api/notes?depth=0', {
        body: JSON.stringify({ title }),
        method: 'POST',
      })
      if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't create a note"), res.status)
      const { doc } = (await res.json()) as { doc: RawNote }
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
    },

    getNote,

    /**
     * The note at `/<slug>`, or `null` when there is none the visitor may read. One of this browser's guest notes is
     * loaded by its id, with its secret; any other note is looked up by slug, which also opens
     * a note shared by its link.
     */
    getNoteBySlug: async (slug: string): Promise<InkNote | null> => {
      const guest = getGuestNoteBySlug(slug)
      if (guest) {
        const note = await getNote(guest.id)
        if (note) return note
      }
      const res = await request(`/api/notes/by-slug/${encodeURIComponent(slug)}`)
      if (res.status === 404) return null
      if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't load the note"), res.status)
      return loaded((await res.json()) as RawNote)
    },

    /**
     * Saves a note's content and title; resolves to the note's slug, which follows the title. `keepalive` lets the
     * request finish after the tab closes (browsers cap such bodies at 64 KB: check with `fitsKeepalive` first).
     */
    saveNote: async (
      id: number,
      data: { content: unknown; title: string },
      { keepalive = false }: { keepalive?: boolean } = {},
    ): Promise<string | null> => {
      const res = await request(`/api/notes/${id}?depth=0`, {
        body: JSON.stringify(data),
        headers: noteHeaders(id),
        keepalive,
        method: 'PATCH',
      })
      if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't save"), res.status)
      try {
        const { doc } = (await res.json()) as { doc?: { slug?: unknown } }
        return typeof doc?.slug === 'string' ? doc.slug : null
      } catch {
        return null
      }
    },

    /** A user's own notes, last changed first. */
    listMyNotes: async (userId: number): Promise<InkNoteListItem[]> => {
      const params = new URLSearchParams({
        depth: '0',
        limit: '100',
        'select[slug]': 'true',
        'select[title]': 'true',
        sort: '-updatedAt',
        'where[owner][equals]': String(userId),
      })
      const res = await request(`/api/notes?${params}`)
      if (!res.ok)
        throw new ApiError(await errorMessage(res, "Couldn't load your notes"), res.status)
      const { docs } = (await res.json()) as { docs: RawNote[] }
      return docs.map((doc) => ({ id: doc.id, slug: doc.slug, title: doc.title || NOTE_UNTITLED }))
    },

    /**
     * Moves every guest note stored in this browser into the logged-in user's account (`POST /api/notes/claim`, at
     * most NOTE_CLAIM_MAX per request). Claimed and failed notes leave the list; on a network error or any other
     * answer the rest stay for the next try.
     */
    claimGuestNotes: async () => {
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
    },

    /** The logged-in user (login cookie or API key), or `null` for a guest. */
    getMe: async (): Promise<InkUser | null> => {
      const res = await request('/api/users/me?depth=0')
      if (!res.ok) return null
      const { user } = (await res.json()) as {
        user: { id: number; role?: string | null; username?: string | null } | null
      }
      return user
        ? { id: user.id, role: user.role ?? undefined, username: user.username ?? undefined }
        : null
    },
  }
}

export type InkClient = ReturnType<typeof createInkClient>
