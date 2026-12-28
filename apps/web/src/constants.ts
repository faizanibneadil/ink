/*
 * Constants shared across the app. Import them from `@/constants`; do not copy the values.
 */

/*
 * The ones the note editor package uses too (guest note secret header, titles, guest notes storage key, ...) are
 * defined there, once, and re-exported here.
 */
export {
  GUEST_NOTES_STORAGE_KEY,
  INK_URL,
  NOTE_CLAIM_MAX,
  NOTE_CONTENT_MAX_BYTES,
  NOTE_CONTENT_TOO_LARGE_MESSAGE,
  NOTE_SECRET_HEADER,
  NOTE_TITLE_MAX_LENGTH,
  NOTE_UNTITLED,
  OLD_GUEST_NOTES_STORAGE_KEY,
  UNSAVED_NOTES_STORAGE_PREFIX,
} from '@ink/editor/constants'

/* ---------------------------------------------------------------- Media */

/**
 * Image types the Media collection accepts.
 * Images only: no SVG (it can carry scripts and is served from this site), no other files. This applies to everyone,
 * admins included, and to every way in (REST, the admin UI, the local API, the Worker).
 */
export const ACCEPTED_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
] as const

/** Largest file the Media collection accepts: 10 MB. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024

export const TOO_LARGE_MESSAGE = 'This image is too large. The maximum is 10 MB.'

/* ---------------------------------------------------------------- Notes */

/** Longest note slug (notes' addresses before short ids), including the `-N` suffix Payload adds when a slug is already taken. */
export const NOTE_SLUG_MAX_LENGTH = 60

/** Room kept in a note slug for Payload's dedupe suffix (`-1` ... `-50`). */
export const NOTE_SLUG_SUFFIX_ROOM = 4

/** Who can open a note (`notes.visibility`), as picked in Share: its owner, or anyone with its link. */
export const NOTE_VISIBILITIES = ['private', 'link'] as const
export type NoteVisibility = (typeof NOTE_VISIBILITIES)[number]

/** What others may do with a Link note (`notes.sharedAccess`), as picked in Share: read it, or change it too. */
export const NOTE_SHARED_ACCESS = ['read', 'write'] as const
export type NoteSharedAccess = (typeof NOTE_SHARED_ACCESS)[number]

/* ---------------------------------------------------------------- Guest notes */

/** A guest note's secret: 20 random bytes as 40 lowercase hex characters. */
export const NOTE_SECRET_BYTES = 20

/* ---------------------------------------------------------------- Users */

export const USER_ROLES = ['admin', 'user'] as const

/** How long (seconds) a login lasts, with a password or Google: 30 days. Logging out ends it on the server at once. */
export const LOGIN_DURATION = 60 * 60 * 24 * 30

/** Longest username Ink makes for a new Google account (from the email address, src/utilities/google-oauth.ts). */
export const USERNAME_MAX_LENGTH = 30

/* ---------------------------------------------------------------- Sign in with Google */

/** Where the login page's "Continue with Google" button goes (src/collections/users/google-auth.ts). */
export const GOOGLE_START_PATH = '/api/users/auth/google'

/** Google sends the browser back here. Add `<site URL>` + this path to the Google OAuth client's redirect URIs. */
export const GOOGLE_CALLBACK_PATH = '/api/users/auth/google/callback'

export const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
export const GOOGLE_ISSUERS: readonly string[] = [
  'accounts.google.com',
  'https://accounts.google.com',
]

/** How long (seconds) a sign-in may stay on Google's pages before the flow's cookies expire. */
export const GOOGLE_OAUTH_COOKIE_MAX_AGE = 600

/**
 * `?error=` values the Google endpoints send back to the login page, and what the page says for each
 * (src/components/Frontend/LoginForm.tsx).
 */
export const GOOGLE_LOGIN_ERRORS = {
  google_cancelled: 'Google sign-in was cancelled.',
  google_failed: "Couldn't sign in with Google. Try again.",
  google_not_configured: 'Sign in with Google is not set up yet.',
  google_account_conflict:
    'This email belongs to an Ink account linked to a different Google account.',
} as const

/* ---------------------------------------------------------------- Logging */

/** Log levels, lowest first (pino's order). */
export const LOG_LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'] as const

/* ---------------------------------------------------------------- Website */

/** The home page's title and description, also shown with a shared link to any note. */
export const SITE_TITLE = 'Ink: free online notepad, no account needed'
export const SITE_DESCRIPTION =
  'Ink is a note editor that runs in your browser. Keep text, checklists, code and tables in one note, with no account needed.'

/** The browser tab's icon, website and admin: "Ink", dark or light with the browser's theme; the .ico where SVG icons don't work. */
export const SITE_ICONS = [
  { sizes: '32x32', url: '/favicon.ico' },
  { type: 'image/svg+xml', url: '/icon.svg' },
]

/** localStorage key of the theme the visitor picked with the header's toggle ('light' | 'dark'); unset = the device's. */
export const THEME_STORAGE_KEY = 'ink-theme'

/** sessionStorage key of the note written on the landing page in this tab (its id). */
export const LANDING_NOTE_STORAGE_KEY = 'ink-landing-note'

/** Fired on `window` to have the open note's last change saved now (NoteCanvas.tsx). A list as `detail` gets a promise to wait for. */
export const SAVE_NOTE_EVENT = 'ink-save-note'

/** Fired on `window` when the sidebar has deleted a note, with the note's id as `detail`. */
export const NOTE_DELETED_EVENT = 'ink-note-deleted'
