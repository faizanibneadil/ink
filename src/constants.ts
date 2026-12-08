/*
 * Constants shared across the app. Import them from `@/constants`; do not copy the values.
 */

/* ---------------------------------------------------------------- Media */

/**
 * Image types the Media collection accepts (and a note's cover / icon may point to).
 * Images only: no SVG (it can carry scripts and is served from this site), no other files. This applies to everyone,
 * admins included, and to every way in (REST, the admin UI, the local API, the Worker).
 */
export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'] as const

/** Largest file the Media collection accepts: 10 MB. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024

export const TOO_LARGE_MESSAGE = 'This image is too large. The maximum is 10 MB.'

/** Note fields that point to a media file (the page header, src/collections/notes.ts). */
export const NOTE_MEDIA_FIELDS = ['cover', 'icon'] as const

/* ---------------------------------------------------------------- Notes */

/** Cover photo position (`notes.coverPosition`): percent from the top, used as `object-position: center <n>%`. */
export const COVER_POSITION_MIN = 0
export const COVER_POSITION_MAX = 100
export const COVER_POSITION_DEFAULT = 50

/** Longest note slug, including the `-N` suffix Payload adds when a slug is already taken. */
export const NOTE_SLUG_MAX_LENGTH = 60

/** Room kept in a note slug for Payload's dedupe suffix (`-1` ... `-50`). */
export const NOTE_SLUG_SUFFIX_ROOM = 4

/* ---------------------------------------------------------------- Users */

export const USER_ROLES = ['admin', 'user'] as const

/* ---------------------------------------------------------------- Logging */

/** Log levels, lowest first (pino's order). */
export const LOG_LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'] as const

/* ---------------------------------------------------------------- Website */

/** Screens narrower than this (in px) are "mobile": the website's side panels start closed there. */
export const MOBILE_BREAKPOINT = 768

/** localStorage key of the theme the visitor picked with the top bar's toggle ('light' | 'dark'); unset = the device's. */
export const THEME_STORAGE_KEY = 'ink-theme'
