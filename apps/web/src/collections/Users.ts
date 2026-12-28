import type { Access, CollectionConfig, FieldAccess } from 'payload'

import { LOGIN_DURATION, USER_ROLES } from '@/constants'
import type { User } from '@/payload-types'

import { googleAuthEndpoint, googleCallbackEndpoint } from './users/google-auth'

export type UserRole = (typeof USER_ROLES)[number]

export const isAdminUser = (user: unknown): boolean =>
  Boolean(user && typeof user === 'object' && (user as Partial<User>).role === 'admin')

/** Admins: every user. Others: only their own account. */
const adminOrSelf: Access = ({ req: { user } }) => {
  if (!user) {
    return false
  }
  if (isAdminUser(user)) {
    return true
  }
  return { id: { equals: user.id } }
}

const adminOnly: Access = ({ req: { user } }) => isAdminUser(user)

/** For fields only admins may set or change through the API. */
const adminOnlyField: FieldAccess = ({ req: { user } }) => isAdminUser(user)

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
  },
  /*
   * `admin`: the Payload admin (`/payload`) is admins-only; a logged-in `user` gets Payload's "unauthorized" page.
   *
   * `create`: the first user is still created on /payload/create-first-user (Payload skips access control there).
   */
  access: {
    admin: ({ req: { user } }) => isAdminUser(user),
    create: adminOnly,
    delete: adminOrSelf,
    read: adminOrSelf,
    update: adminOrSelf,
  },
  hooks: {
    beforeChange: [
      // The very first user (created on /create-first-user, nobody logged in) must be an admin, otherwise nobody
      // could ever open the Payload dashboard.
      async ({ data, operation, req }) => {
        if (operation === 'create') {
          const { totalDocs } = await req.payload.count({ collection: 'users', overrideAccess: true, req })
          if (totalDocs === 0) {
            return { ...data, role: 'admin' }
          }
        }
        return data
      },
    ],
  },
  auth: {
    // The cookie, its token and the session on the server (Payload's `useSessions`), for Google logins too
    tokenExpiration: LOGIN_DURATION,
    // Per-user API keys ("Enable API Key" on the user's page). MCP clients authenticate to `/api/mcp` with the header
    // `Authorization: users API-Key <key>` (see src/mcp.ts). An API key acts as that user, with that user's role.
    useAPIKey: true,
    loginWithUsername: {
      allowEmailLogin: false,
      requireEmail: false,
      requireUsername: true,
    },
  },
  // Sign in with Google: GET /api/users/auth/google and /api/users/auth/google/callback (src/collections/users/google-auth.ts)
  endpoints: [googleAuthEndpoint, googleCallbackEndpoint],
  fields: [
    {
      // Payload's own email field, merged with this access rule. A user who could change it could take someone else's
      // address and block that person's Google sign-in (users/google-auth.ts looks accounts up by email)
      name: 'email',
      type: 'email',
      access: {
        create: adminOnlyField,
        update: adminOnlyField,
      },
    },
    {
      name: 'name',
      type: 'text',
      // Set from the Google account when a user signs in with Google for the first time
    },
    {
      name: 'googleId',
      type: 'text',
      label: 'Google account ID',
      unique: true,
      index: true,
      admin: {
        position: 'sidebar',
        description:
          'Set when this user signs in with Google. Clear it to unlink the Google account.',
      },
      // Only Ink sets it (local API) or an admin clears it: a user who could set it could make someone else's Google
      // account sign in to their own account
      access: {
        create: adminOnlyField,
        update: adminOnlyField,
      },
    },
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'user',
      options: USER_ROLES.map((role) => ({ label: role === 'admin' ? 'Admin' : 'User', value: role })),
      // Available on `req.user` without a database lookup (it is part of the login token).
      saveToJWT: true,
      // A `user` can never make itself `admin`
      access: {
        create: adminOnlyField,
        update: adminOnlyField,
      },
    },
  ],
  versions: false,
}
