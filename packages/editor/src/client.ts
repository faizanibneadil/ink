import { INK_URL, NOTE_CLAIM_MAX, NOTE_SECRET_HEADER, NOTE_UNTITLED } from './constants'
import {
  addGuestNote,
  getGuestNote,
  listGuestNotes,
  listOldGuestNotes,
  removeGuestNotes,
  removeOldGuestNote,
  updateGuestNote,
} from './guest-notes'

/*
 * Calls to Ink's REST API (Payload's, at `<baseUrl>/api`). This is the only module that sends a guest note's secret:
 * in the `x-ink-note-secret` header of requests for that note, never in a URL. Browser only.
 */

/** A note as the editor uses it. `owner` is the owning user's id, `null` for a guest note. */
export type InkNote = {
  content?: unknown
  /** The address of the note's cover picture. */
  cover?: string | null
  /** How far down the cover its middle is shown (percent). */
  coverPosition?: number | null
  icon?: string | null
  /** 11 letters and numbers; the note's page is `<Ink>/<id>`. */
  id: string
  owner: number | null
  /** How many times its text was changed: sent back when saving, so nobody's newer text is replaced unseen. */
  revision?: number | null
  /** What others may do while it is Link or Public: read it, or change its text too. */
  sharedAccess?: 'read' | 'write' | null
  title?: string | null
  /** Who may open the note: its owner, anyone with its link, or everyone. */
  visibility?: 'link' | 'private' | 'public' | null
}

/** A note in a list of notes. */
export type InkNoteListItem = { id: string; title: string }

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
  id: string
  owner?: unknown
  revision?: number | null
  secret?: string
  sharedAccess?: InkNote['sharedAccess']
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
  revision: note.revision,
  sharedAccess: note.sharedAccess,
  title: note.title,
  visibility: note.visibility,
})

/** The secret header for a guest note stored in this browser; none for any other note. */
const noteHeaders = (id: string): Record<string, string> => {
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

  /** The note at `/<id>`, or `null` when there is none the visitor may read. */
  const getNote = async (id: string): Promise<InkNote | null> => {
    const res = await request(`/api/notes/${encodeURIComponent(id)}?depth=1`, {
      headers: noteHeaders(id),
    })
    if (res.status === 404 || res.status === 403) return null
    if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't load the note"), res.status)
    const note = loaded((await res.json()) as RawNote)
    // A save sent as the page closed can give the note a title this browser never heard of. Nothing is stored for a note
    // that is not a guest's here
    updateGuestNote(id, note.title || NOTE_UNTITLED)
    return note
  }

  return {
    baseUrl: root,

    /** Calls the API at `path` (e.g. `/api/users/me`) with the client's headers and credentials. */
    request,

    /**
     * Creates a note with `title`. A guest's note is stored in this browser
     * with its secret (the only time the server sends it); a logged-in user's note belongs to them.
     */
    createNote: async (title: string = NOTE_UNTITLED): Promise<{ id: string }> => {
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
          title: doc.title || NOTE_UNTITLED,
        })
      }
      return { id: doc.id }
    },

    getNote,

    /**
     * Saves a note's content and title; resolves to its new revision. With `revision`, the one the content started
     * from, it throws an ApiError with status 409 when the note was changed since; without it, that is replaced. `keepalive` lets the request finish after the tab closes (browsers cap such bodies at 64 KB: check with `fitsKeepalive` first).
     */
    saveNote: async (
      id: string,
      data: { content: unknown; title: string },
      { keepalive = false, revision }: { keepalive?: boolean; revision?: number } = {},
    ): Promise<number | undefined> => {
      const seen = revision === undefined ? '' : `&revision=${revision}`
      const res = await request(`/api/notes/${id}?depth=0${seen}`, {
        body: JSON.stringify(data),
        headers: noteHeaders(id),
        keepalive,
        method: 'PATCH',
      })
      if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't save"), res.status)
      const { doc } = (await res.json()) as { doc?: RawNote }
      return doc?.revision ?? undefined
    },

    /**
     * Deletes a note for good. A guest's leaves this browser's list too, also when the server no longer has it; on any
     * other error it stays, as its secret is the only way to delete it later.
     */
    deleteNote: async (id: string): Promise<void> => {
      const guest = getGuestNote(id)
      const res = await request(`/api/notes/${encodeURIComponent(id)}?depth=0`, {
        headers: noteHeaders(id),
        method: 'DELETE',
      })
      // Payload answers 403 for a note that is gone, and also when a login has expired: only a guest's is surely gone
      const gone = guest && (res.status === 403 || res.status === 404)
      if (!res.ok && !gone) {
        throw new ApiError(await errorMessage(res, "Couldn't delete the note"), res.status)
      }
      removeGuestNotes([id])
    },

    /** A user's own notes, last changed first. */
    listMyNotes: async (userId: number): Promise<InkNoteListItem[]> => {
      const params = new URLSearchParams({
        depth: '0',
        limit: '100',
        'select[title]': 'true',
        sort: '-updatedAt',
        'where[owner][equals]': String(userId),
      })
      const res = await request(`/api/notes?${params}`)
      if (!res.ok)
        throw new ApiError(await errorMessage(res, "Couldn't load your notes"), res.status)
      const { docs } = (await res.json()) as { docs: RawNote[] }
      return docs.map((doc) => ({ id: doc.id, title: doc.title || NOTE_UNTITLED }))
    },

    /**
     * Moves every guest note stored in this browser into the logged-in user's account (`POST /api/notes/claim`, at
     * most NOTE_CLAIM_MAX per request). Claimed notes and failed ones (not a guest's any more) leave the list; the
     * rest, and all of them on a network error or any other answer, stay for the next try.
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
          claimed?: string[]
          failed?: string[]
        }
        removeGuestNotes([...claimed, ...failed])
      }
    },

    /**
     * Guest notes this browser stored when note ids were numbers: asks for each one's new id, with its secret, and moves
     * it to today's list. Call it before anything that uses the list. A note that can't be asked for now stays for the
     * next try.
     */
    upgradeGuestNotes: async () => {
      for (const { createdAt, secret, title } of listOldGuestNotes()) {
        const res = await request('/api/notes/by-secret', { headers: { [NOTE_SECRET_HEADER]: secret } })
        if (res.status !== 200) return
        const { id } = (await res.json()) as { id: string | null }
        if (id) {
          addGuestNote({ createdAt, id, secret, title })
          if (!getGuestNote(id)) return // Storage full: the old list still has the secret
        }
        removeOldGuestNote(secret)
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
