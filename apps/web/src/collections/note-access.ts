import { randomBytes } from 'node:crypto'

import type { Access, AccessResult, FieldAccess, PayloadRequest, Where } from 'payload'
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

/** The guest note secret a request holds, if any. */
const noteSecretOf = (req: PayloadRequest): string | null => {
  const secret = req.context?.noteSecret ?? req.headers?.get(NOTE_SECRET_HEADER)
  return isNoteSecret(secret) ? secret : null
}

/**
 * The guest note whose secret the request holds: Payload's `hasCartSecretAccess`, for notes. The secret comes from
 * `req.context.noteSecret` (set by server code) or the `x-ink-note-secret` header. Payload's `?secret=` query
 * parameter is not accepted: Workers Logs keep full request URLs (`redact_query_string: false` in wrangler.jsonc).
 * Always a Where query or `false`, never `true`.
 */
export const hasNoteSecretAccess: Access = ({ req }) => {
  const secret = noteSecretOf(req)
  return secret !== null && { secret: { equals: secret } }
}

/** The notes made Public in Share: anyone may list and read them. */
export const isPublicNote: Access = () => ({ visibility: { equals: 'public' } })

/**
 * The one note asked for by its id, unless it is Private: having the id is having the link (ids are random,
 * src/utilities/note-id.ts). Payload passes `id` only when a single note is read, so a list never shows a "Link" note.
 */
export const hasNoteLink: Access = ({ id }): AccessResult =>
  typeof id === 'string'
    ? { and: [{ id: { equals: id } }, { visibility: { in: ['link', 'public'] } }] }
    : false

/** The one note asked for by its id, when its owner lets everyone who can open it change it too ("Read and write"). */
export const hasNoteWriteLink: Access = (args): AccessResult => {
  const link = hasNoteLink(args) as Where | false
  return link && { and: [link, { sharedAccess: { equals: 'write' } }] }
}

/**
 * For the fields only the note's owner, its guest or an admin may change: someone who writes in a shared note changes
 * its text, not who can see it or its cover. `doc` is the stored note, with its secret.
 */
export const managesNote: FieldAccess = ({ doc, req }) => {
  if (isAdminUser(req.user)) return true
  const owner = doc?.owner && typeof doc.owner === 'object' ? doc.owner.id : doc?.owner
  if (req.user && owner === req.user.id) return true
  const secret = noteSecretOf(req)
  return secret !== null && doc?.secret === secret
}

/** A new guest note's secret: 20 random bytes as hex (Payload's carts use `crypto.randomBytes(20)` the same way). */
export const newNoteSecret = (): string => randomBytes(NOTE_SECRET_BYTES).toString('hex')
