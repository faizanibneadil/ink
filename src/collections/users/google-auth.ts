import {
  createAuthToken,
  type Endpoint,
  generatePayloadCookie,
  parseCookies,
  type PayloadRequest,
} from 'payload'

import { GOOGLE_LOGIN_ERRORS } from '@/constants'
import type { User } from '@/payload-types'
import {
  buildGoogleAuthUrl,
  clearFlowCookie,
  codeChallenge,
  exchangeGoogleCode,
  getGoogleConfig,
  GOOGLE_COOKIES,
  type GoogleProfile,
  googleRedirectUri,
  randomToken,
  setFlowCookie,
  usernameBaseFromEmail,
} from '@/utilities/google-oauth'
import { safeNext } from '@/utilities/safe-next'

/*
 * Sign in with Google, as two endpoints of the `users` collection (the same flow as Formly's, adapted to Payload v4
 * and Cloudflare Workers):
 *
 * 1. `GET /api/users/auth/google?next=/some-path`: stores a PKCE verifier, a state and `next` in short-lived
 *    HttpOnly cookies and sends the browser to Google.
 * 2. `GET /api/users/auth/google/callback`: checks the state, trades the code for the Google profile, finds or makes
 *    the Ink user, starts a Payload session with `createAuthToken` (the same token and session a password login
 *    makes) and sets the `payload-token` cookie. Then it goes to `next`, where the website claims this browser's
 *    guest notes into the account (src/components/Frontend/SessionProvider.tsx), as after a password login.
 *
 * Errors go back to `/login?error=<key of GOOGLE_LOGIN_ERRORS>`.
 */

type ErrorKey = keyof typeof GOOGLE_LOGIN_ERRORS

/** The site's own URL: Payload's `serverURL`, or the request's origin when it is not set (local runs). */
const siteUrl = (req: PayloadRequest) =>
  (req.payload.config.serverURL || new URL(req.url ?? 'http://localhost:3000').origin).replace(
    /\/+$/,
    '',
  )

const isSecure = (req: PayloadRequest) => siteUrl(req).startsWith('https://')

const redirect = (location: string, headers = new Headers()) => {
  headers.set('Location', location)
  return new Response(null, { headers, status: 302 })
}

const loginError = (req: PayloadRequest, error: ErrorKey, next: string, headers?: Headers) => {
  const url = new URL('/login', siteUrl(req))
  url.searchParams.set('error', error)
  if (next !== '/') url.searchParams.set('next', next)
  return redirect(url.toString(), headers)
}

/** `GET /api/users/auth/google`: starts the sign-in and sends the browser to Google. */
export const googleAuthEndpoint: Endpoint = {
  method: 'get',
  path: '/auth/google',
  handler: async (req) => {
    const next = safeNext(new URL(req.url ?? siteUrl(req)).searchParams.get('next'))
    const config = getGoogleConfig()
    if (!config) return loginError(req, 'google_not_configured', next)

    const verifier = randomToken(32)
    const state = randomToken(24)
    const secure = isSecure(req)
    const headers = new Headers()
    setFlowCookie(headers, GOOGLE_COOKIES.verifier, verifier, secure)
    setFlowCookie(headers, GOOGLE_COOKIES.state, state, secure)
    setFlowCookie(headers, GOOGLE_COOKIES.next, next, secure)
    return redirect(
      buildGoogleAuthUrl({
        challenge: await codeChallenge(verifier),
        clientId: config.clientId,
        redirectUri: googleRedirectUri(siteUrl(req)),
        state,
      }),
      headers,
    )
  },
}

/** A free username: `base`, else `base2`, `base3`, ... */
const freeUsername = async (req: PayloadRequest, base: string) => {
  const { docs } = await req.payload.find({
    collection: 'users',
    depth: 0,
    limit: 0,
    overrideAccess: true,
    pagination: false,
    req,
    select: { username: true },
    where: { username: { like: base } },
  })
  const taken = new Set(docs.map((doc) => doc.username))
  if (!taken.has(base)) return base
  for (let n = 2; ; n++) {
    if (!taken.has(`${base}${n}`)) return `${base}${n}`
  }
}

/**
 * The Ink user for a Google account:
 * - the user already linked to it (`googleId`),
 * - else the user with the same (Google-verified) email, which gets linked, unless it is linked to another Google
 *   account (`'conflict'`),
 * - else a new `user` with a username made from the email and a random password nobody knows (they sign in with
 *   Google; an admin can set a password later).
 */
export const findOrCreateGoogleUser = async (
  req: PayloadRequest,
  profile: GoogleProfile,
): Promise<User | 'conflict'> => {
  const { payload } = req
  const [linked] = (
    await payload.find({
      collection: 'users',
      depth: 0,
      limit: 1,
      overrideAccess: true,
      req,
      where: { googleId: { equals: profile.sub } },
    })
  ).docs
  if (linked) return linked

  const [sameEmail] = (
    await payload.find({
      collection: 'users',
      depth: 0,
      limit: 1,
      overrideAccess: true,
      req,
      where: { email: { equals: profile.email } },
    })
  ).docs
  if (sameEmail) {
    if (sameEmail.googleId && sameEmail.googleId !== profile.sub) return 'conflict'
    return payload.update({
      collection: 'users',
      data: { googleId: profile.sub, name: sameEmail.name || profile.name },
      depth: 0,
      id: sameEmail.id,
      overrideAccess: true,
      req,
    })
  }

  return payload.create({
    collection: 'users',
    data: {
      email: profile.email,
      googleId: profile.sub,
      name: profile.name,
      password: randomToken(32),
      role: 'user',
      username: await freeUsername(req, usernameBaseFromEmail(profile.email)),
    },
    depth: 0,
    overrideAccess: true,
    req,
  })
}

/** `GET /api/users/auth/google/callback`: Google sends the browser back here. */
export const googleCallbackEndpoint: Endpoint = {
  method: 'get',
  path: '/auth/google/callback',
  handler: async (req) => {
    const url = new URL(req.url ?? siteUrl(req))
    const cookies = parseCookies(req.headers)
    const next = safeNext(decodeURIComponent(cookies.get(GOOGLE_COOKIES.next) ?? ''))
    const verifier = cookies.get(GOOGLE_COOKIES.verifier)
    const expectedState = cookies.get(GOOGLE_COOKIES.state)

    // The flow's cookies are used once
    const secure = isSecure(req)
    const headers = new Headers()
    for (const name of Object.values(GOOGLE_COOKIES)) clearFlowCookie(headers, name, secure)

    const config = getGoogleConfig()
    if (!config) return loginError(req, 'google_not_configured', next, headers)

    // Closed the consent page, or picked "Cancel"
    if (url.searchParams.get('error')) return loginError(req, 'google_cancelled', next, headers)

    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    // The state must be the one this browser started with (stops a login started by another site, CSRF)
    if (
      !code ||
      !state ||
      !verifier ||
      !expectedState ||
      state !== decodeURIComponent(expectedState)
    ) {
      return loginError(req, 'google_failed', next, headers)
    }

    try {
      const profile = await exchangeGoogleCode({
        code,
        config,
        redirectUri: googleRedirectUri(siteUrl(req)),
        verifier: decodeURIComponent(verifier),
      })
      if (!profile) return loginError(req, 'google_failed', next, headers)

      const found = await findOrCreateGoogleUser(req, profile)
      if (found === 'conflict') return loginError(req, 'google_account_conflict', next, headers)

      const collectionConfig = req.payload.collections.users.config
      // The whole stored user (with its sessions), as Payload's own login operation uses it
      const user = await req.payload.db.findOne<Record<string, unknown> & { id: number }>({
        collection: 'users',
        req,
        where: { id: { equals: found.id } },
      })
      if (!user) return loginError(req, 'google_failed', next, headers)
      user.collection = 'users'
      user._strategy = 'local-jwt'

      const { token } = await createAuthToken({
        type: 'login',
        collectionConfig,
        email: profile.email,
        label: 'Google',
        req,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the stored document is the authenticated user
        user: user as any,
      })
      headers.append(
        'Set-Cookie',
        generatePayloadCookie({
          collectionAuthConfig: collectionConfig.auth,
          cookiePrefix: req.payload.config.cookiePrefix,
          token,
        }),
      )
      return redirect(new URL(next, siteUrl(req)).toString(), headers)
    } catch (err) {
      req.payload.logger.error({ err, msg: 'Sign in with Google failed' })
      return loginError(req, 'google_failed', next, headers)
    }
  },
}
