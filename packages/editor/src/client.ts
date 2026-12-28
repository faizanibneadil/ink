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
import { noteTitleFrom } from './note-title'
import { textHash } from './text-hash'
import { listUnsavedNotes, removeUnsavedNote } from './unsaved-notes'

/*
 * Calls to Ink's REST API (Payload's, at `<baseUrl>/api`). This is the only module that sends a guest note's secret:
 * in the `x-ink-note-secret` header of requests for that note, never in a URL. Browser only.
 */

/** A note as the editor uses it. `owner` is the owning user's id, `null` for a guest note. */
export type InkNote = {
  content?: unknown
  /** 11 letters and numbers; the note's page is `<Ink>/<id>`. */
  id: string
  owner: number | null
  /** How many times its text was changed: sent back when saving, so nobody's newer text is replaced unseen. */
  revision?: number | null
  /** What others may do while it is Link: read it, or change its text too. */
  sharedAccess?: 'read' | 'write' | null
  title?: string | null
  /** `content` is this user's text kept in this browser, not saved yet (unsaved-notes.ts). */
  unsaved?: boolean
  /** Who may open the note: its owner, anyone with its link, or everyone. */
  visibility?: 'link' | 'private' | null
}

/** A note in a list of notes. */
export type InkNoteListItem = { id: string; title: string }

/** What the editor needs to link a note to others: `noteLinks()` of an InkClient makes one. */
export type NoteLinkSource = {
  /**
   * One page (from 1) of the visitor's notes whose title has every word of `query`, last changed first. Without it,
   * links show and open, but typing `#` lists nothing.
   */
  findNotes?: (query: string, page: number) => Promise<{ hasMore: boolean; notes: InkNoteListItem[] }>
  /** Today's titles of the visitor's own notes among `ids`. */
  getTitles?: (ids: string[]) => Promise<InkNoteListItem[]>
  /** The address of a note's page. */
  noteUrl: (id: string) => string
}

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

/** Notes in one page of `findNotes`. */
const FIND_PAGE_SIZE = 30

/** Most words of a search that count, and the most bytes of each: D1 refuses a LIKE pattern over 50 bytes. */
const FIND_MAX_WORDS = 8
const FIND_MAX_WORD_BYTES = 48

/** Most ids asked for at once by `getTitles`: D1 takes at most 100 values in one query. */
const TITLES_PAGE_SIZE = 50

const searchWords = (query: string) =>
  query
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, FIND_MAX_WORDS)
    .map((word) => {
      let cut = word
      while (new TextEncoder().encode(cut).byteLength > FIND_MAX_WORD_BYTES) cut = cut.slice(0, -1)
      return cut
    })

/** Whether a note's title has every word of `query`, in any order and case. */
export const titleMatches = (title: string, query: string) => {
  const text = title.toLowerCase()
  return searchWords(query).every((word) => text.includes(word.toLowerCase()))
}

type RawNote = {
  content?: unknown
  createdAt: string
  id: string
  owner?: unknown
  revision?: number | null
  secret?: string
  sharedAccess?: InkNote['sharedAccess']
  title?: string | null
  visibility?: InkNote['visibility']
}

const loaded = (note: RawNote): InkNote => ({
  content: note.content,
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

  /**
   * Creates a note with `title`. A guest's note is stored in this browser
   * with its secret (the only time the server sends it); a logged-in user's note belongs to them. `userId`: the user
   * the page knows, so that a guest note made because their login had ended is only claimed by them.
   */
  const createNote = async (
    title: string = NOTE_UNTITLED,
    { content, userId }: { content?: unknown[]; userId?: number } = {},
  ): Promise<{ id: string }> => {
    const res = await request('/api/notes?depth=0', {
      body: JSON.stringify({ content, title }),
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
        userId,
      })
    }
    return { id: doc.id }
  }

  /**
   * Saves a note's content and title; resolves to its new revision. With `revision`, the one the content started
   * from, it throws an ApiError with status 409 when the note was changed since, unless its text is `lastSent`, what was
   * sent before (the answer may have got lost); without it, that is replaced. `keepalive` lets the request finish after the tab closes (browsers cap such bodies at 64 KB: check with `fitsKeepalive` first).
   */
  const saveNote = async (
    id: string,
    data: { content: unknown; title: string },
    {
      keepalive = false,
      lastSent,
      revision,
    }: { keepalive?: boolean; lastSent?: unknown[]; revision?: number } = {},
  ): Promise<number | undefined> => {
    const sent = lastSent ? `&sent=${textHash(lastSent)}` : ''
    const seen = revision === undefined ? '' : `&revision=${revision}${sent}`
    const res = await request(`/api/notes/${id}?depth=0${seen}`, {
      body: JSON.stringify(data),
      headers: noteHeaders(id),
      keepalive,
      method: 'PATCH',
    })
    if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't save"), res.status)
    const { doc } = (await res.json()) as { doc?: RawNote }
    return doc?.revision ?? undefined
  }

  /** One page of notes' ids and titles. */
  const listNotes = async (query: Record<string, string>) => {
    const params = new URLSearchParams({ depth: '0', 'select[title]': 'true', ...query })
    const res = await request(`/api/notes?${params}`)
    if (!res.ok) throw new ApiError(await errorMessage(res, "Couldn't load your notes"), res.status)
    const { docs, hasNextPage } = (await res.json()) as { docs: RawNote[]; hasNextPage: boolean }
    return {
      hasMore: hasNextPage,
      notes: docs.map((doc) => ({ id: doc.id, title: doc.title || NOTE_UNTITLED })),
    }
  }

  /** The logged-in user (login cookie or API key), or `null` for a guest. */
  const getMe = async (): Promise<InkUser | null> => {
    const res = await request('/api/users/me?depth=0')
    if (!res.ok) return null
    const { user } = (await res.json()) as {
      user: { id: number; role?: string | null; username?: string | null } | null
    }
    return user
      ? { id: user.id, role: user.role ?? undefined, username: user.username ?? undefined }
      : null
  }

  /**
   * What the editor of the note `noteId` needs to link to the visitor's other notes: a user's own notes from the
   * server, a guest's from this browser's list. `userId`: who is logged in (`null`: nobody); without it, Ink is asked.
   */
  const noteLinks = ({
    noteId = null,
    userId,
  }: { noteId?: string | null; userId?: number | null } = {}): NoteLinkSource => {
    let me = userId
    const getUserId = async () => (me === undefined ? (me = (await getMe())?.id ?? null) : me)
    // `baseUrl` may be a backend that forwards to Ink (`/api/ink`): notes' pages are not there
    const site = root.startsWith('/') ? INK_URL : root

    return {
      findNotes: async (query, page) => {
        const owner = await getUserId()
        if (owner === null) {
          const notes = listGuestNotes()
            .filter(({ id, title }) => id !== noteId && titleMatches(title, query))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map(({ id, title }) => ({ id, title }))
          return { hasMore: false, notes }
        }
        const where: Record<string, string> = { 'where[and][0][owner][equals]': String(owner) }
        if (noteId !== null) where['where[and][1][id][not_equals]'] = noteId
        // shortcut: SQL LIKE, so % and _ match anything and only English letters ignore case, use a search index if missed
        searchWords(query).forEach((word, index) => {
          where[`where[and][${index + 2}][title][contains]`] = word
        })
        return listNotes({
          limit: String(FIND_PAGE_SIZE),
          page: String(page),
          sort: '-updatedAt,id',
          ...where,
        })
      },
      getTitles: async (ids) => {
        const owner = await getUserId()
        if (owner === null) {
          return listGuestNotes()
            .filter(({ id }) => ids.includes(id))
            .map(({ id, title }) => ({ id, title }))
        }
        // A saved note may hold anything as an id, and one the server refuses would fail the whole request
        const valid = ids.filter((id) => typeof id === 'string' && /^[0-9A-Za-z]+$/.test(id))
        const pages: Promise<{ notes: InkNoteListItem[] }>[] = []
        for (let start = 0; start < valid.length; start += TITLES_PAGE_SIZE) {
          pages.push(
            listNotes({
              limit: String(TITLES_PAGE_SIZE),
              'where[id][in]': valid.slice(start, start + TITLES_PAGE_SIZE).join(','),
              'where[owner][equals]': String(owner),
            }),
          )
        }
        return (await Promise.all(pages)).flatMap(({ notes }) => notes)
      },
      noteUrl: (id) => `${site}/${encodeURIComponent(id)}`,
    }
  }

  return {
    baseUrl: root,

    /** Calls the API at `path` (e.g. `/api/users/me`) with the client's headers and credentials. */
    request,

    createNote,

    getNote,

    saveNote,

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
    listMyNotes: async (userId: number): Promise<InkNoteListItem[]> =>
      (
        await listNotes({
          limit: '100',
          sort: '-updatedAt',
          'where[owner][equals]': String(userId),
        })
      ).notes,

    /**
     * Moves every guest note stored in this browser into the logged-in user's account (`POST /api/notes/claim`, at
     * most NOTE_CLAIM_MAX per request). Claimed notes and failed ones (not a guest's any more) leave the list; the
     * rest, and all of them on a network error or any other answer, stay for the next try. So do notes made after
     * another user's login had ended (`userId`: who is logged in).
     */
    claimGuestNotes: async (userId?: number) => {
      const notes = listGuestNotes().filter((note) => note.userId === undefined || note.userId === userId)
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
     * Saves the text this browser kept when `userId`'s login had ended, once they are logged in again. Text of a note
     * changed somewhere else since stays kept: opening the note asks which one to keep. A note that is gone, or not
     * theirs to write in any more, becomes a new note. The rest (a network error) stays for the next try.
     */
    syncUnsavedNotes: async (userId: number) => {
      for (const { content, id, revision } of listUnsavedNotes(userId)) {
        const title = noteTitleFrom(content)
        try {
          await saveNote(id, { content, title }, { revision }).catch(async (error: unknown) => {
            if (!(error instanceof ApiError) || ![403, 404].includes(error.status)) throw error
            await createNote(title, { content, userId })
          })
          removeUnsavedNote(userId, id)
        } catch {
          // Still kept
        }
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

    getMe,

    noteLinks,
  }
}

export type InkClient = ReturnType<typeof createInkClient>
