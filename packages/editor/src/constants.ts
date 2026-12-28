/*
 * Constants the Ink app (server and website) and every site using @ink/editor share. Server-safe: no React, no
 * browser APIs. The app re-exports them from its own constants (apps/web/src/constants.ts); do not copy the values.
 * Import them from `@ink/editor/constants`.
 */

/** Ink's production site: where an InkClient sends notes unless it is given another `baseUrl`. */
export const INK_URL = 'https://ink.devslix.com'

/**
 * Request header carrying a guest note's secret (apps/web/src/collections/note-access.ts). A header, not a `?secret=`
 * query parameter: Workers Logs keep full URLs, never request headers.
 */
export const NOTE_SECRET_HEADER = 'x-ink-note-secret'

/** Most guest notes one `POST /api/notes/claim` request may claim. */
export const NOTE_CLAIM_MAX = 50

/**
 * Largest note content (`notes.content`, BlockNote's document as JSON): 1 MB of UTF-8, half of the 2 MB D1 allows for a
 * row (https://developers.cloudflare.com/d1/platform/limits/).
 */
export const NOTE_CONTENT_MAX_BYTES = 1_000_000

export const NOTE_CONTENT_TOO_LARGE_MESSAGE =
  'This note is too large to save. The maximum is 1 MB.'

/** Longest note title (`notes.title`). The editor sets it from the note's first block on every save. */
export const NOTE_TITLE_MAX_LENGTH = 200

/** Title given to a note whose first block is empty. */
export const NOTE_UNTITLED = 'Untitled'

/**
 * localStorage key of the guest notes made in this browser: `[{ id, secret, title, createdAt }]` (guest-notes.ts).
 * Cleared as the notes are claimed after a login.
 */
export const GUEST_NOTES_STORAGE_KEY = 'ink-guest-notes-v2'

/** The same list from when note ids were numbers. Emptied by `upgradeGuestNotes` (client.ts). */
export const OLD_GUEST_NOTES_STORAGE_KEY = 'ink-guest-notes'

/** Start of the localStorage keys of text kept while a login has ended: `<prefix><user id>:<note id>` (unsaved-notes.ts). */
export const UNSAVED_NOTES_STORAGE_PREFIX = 'ink-unsaved-note:'
