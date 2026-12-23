import { randomBytes } from 'node:crypto'

import type { Access, AccessResult, Where } from 'payload'
import { combineWhereConstraints } from 'payload/shared'

import { NOTE_SECRET_BYTES, NOTE_SECRET_HEADER } from '@/constants'

import { isAdminUser } from './Users'

/*
 * Access rules for notes (src/collections/notes.ts).
 *
 * Modelled on Payload's ecommerce plugin (guest carts): a note created by a visitor who is not logged in gets a
 * random `secret`, and whoever holds the note's id and that secret may read, change and delete it until it is claimed
 * into an account (POST /api/notes/claim). Every rule returns `true`, `false` or a Where query; a Where query is
 * ANDed with the request's own query by Payload, so a wrong or missing secret matches no note and never widens access.
 */

/**
 * Combines access functions with OR: `true` if any returns `true`, `false` if all return `false`, otherwise the
 * Where queries joined with OR. A copy of the plugin's `accessOR` (packages/plugin-ecommerce/src/utilities/
 * accessComposition.ts), so Ink does not depend on the ecommerce plugin.
 */
export const or = (...accessFunctions: Access[]): Access => {
  return async (args) => {
    const whereQueries: Where[] = []
    for (const access of accessFunctions) {
      const result = await access(args)
      if (result === true) {
        return true
      }
      if (result && typeof result === 'object') {
        whereQueries.push(result)
      }
    }
    return whereQueries.length > 0 ? combineWhereConstraints(whereQueries, 'or') : false
  }
}

export const isAdmin: Access = ({ req }) => isAdminUser(req.user)

export const isLoggedIn: Access = ({ req }) => Boolean(req.user)

/** The notes of the logged-in user. */
export const isOwner: Access = ({ req }) => (req.user ? { owner: { equals: req.user.id } } : false)

/** A visitor who is not logged in. */
export const isGuest: Access = ({ req }) => !req.user

const SECRET_PATTERN = new RegExp(`^[0-9a-f]{${NOTE_SECRET_BYTES * 2}}$`)

/** Whether `value` looks like a secret minted by `newNoteSecret()`; anything else matches no note, so no query runs. */
export const isNoteSecret = (value: unknown): value is string =>
  typeof value === 'string' && SECRET_PATTERN.test(value)

/**
 * The guest note whose secret the request holds: Payload's `hasCartSecretAccess`, for notes. The secret comes from
 * `req.context.noteSecret` (set by server code) or the `x-ink-note-secret` header. Payload's `?secret=` query
 * parameter is not accepted: Workers Logs keep full request URLs (`redact_query_string: false` in wrangler.jsonc).
 * Always a Where query or `false`, never `true`.
 */
export const hasNoteSecretAccess: Access = ({ req }) => {
  const secret = req.context?.noteSecret ?? req.headers?.get(NOTE_SECRET_HEADER)
  if (!isNoteSecret(secret)) {
    return false
  }
  return { secret: { equals: secret } }
}

/** The notes made Public in Share: anyone may list and read them. */
export const isPublicNote: Access = () => ({ visibility: { equals: 'public' } })

/**
 * The one note whose link the visitor opened, unless it is Private. Only GET /api/notes/by-slug/:slug sets
 * `linkSlug` (./note-by-slug.ts): asking for a list or for an id never shows a "Link" note, so ids cannot be counted
 * through to find them.
 */
export const hasNoteLink: Access = ({ req }): AccessResult => {
  const slug = req.context?.linkSlug
  return typeof slug === 'string'
    ? { and: [{ slug: { equals: slug } }, { visibility: { in: ['link', 'public'] } }] }
    : false
}

/** A new guest note's secret: 20 random bytes as hex (Payload's carts use `crypto.randomBytes(20)` the same way). */
export const newNoteSecret = (): string => randomBytes(NOTE_SECRET_BYTES).toString('hex')
