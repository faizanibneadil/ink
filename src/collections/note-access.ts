import type { Access, Where } from 'payload'
import { combineWhereConstraints } from 'payload/shared'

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
