import {
  GOOGLE_AUTH_URL,
  GOOGLE_CALLBACK_PATH,
  GOOGLE_ISSUERS,
  GOOGLE_OAUTH_COOKIE_MAX_AGE,
  GOOGLE_TOKEN_URL,
  USERNAME_MAX_LENGTH,
} from '@/constants'

/*
 * "Sign in with Google" without any Google SDK (googleapis does not run on Cloudflare Workers): the OAuth 2.0
 * authorization code flow with PKCE, using `fetch` and Web Crypto only. Used by the two endpoints in
 * src/collections/users/google-auth.ts.
 */

export type GoogleConfig = { clientId: string; clientSecret: string }

/**
 * The Google OAuth client from the environment, or `null` when it is not set up. Read on every request, never at
 * module load: on the Worker `process.env` is only filled in once a request runs.
 */
export const getGoogleConfig = (): GoogleConfig | null => {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()
  return clientId && clientSecret ? { clientId, clientSecret } : null
}

/** The callback URL Google sends the browser back to. Must be listed exactly in the Google OAuth client. */
export const googleRedirectUri = (serverURL: string) =>
  `${serverURL.replace(/\/+$/, '')}${GOOGLE_CALLBACK_PATH}`

/* ---------------------------------------------------------------- PKCE + state */

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

/** A random URL-safe string of `bytes` random bytes. */
export const randomToken = (bytes = 32) => base64Url(crypto.getRandomValues(new Uint8Array(bytes)))

/** PKCE S256 code challenge of a code verifier. */
export const codeChallenge = async (verifier: string) =>
  base64Url(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))),
  )

/** Google's consent page for this client, asking for the visitor's email and profile. */
export const buildGoogleAuthUrl = ({
  challenge,
  clientId,
  redirectUri,
  state,
}: {
  challenge: string
  clientId: string
  redirectUri: string
  state: string
}) => {
  const url = new URL(GOOGLE_AUTH_URL)
  url.search = new URLSearchParams({
    client_id: clientId,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    // Always lets the visitor pick the account, so someone signed in to several Google accounts gets the right one
    prompt: 'select_account',
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
  }).toString()
  return url.toString()
}

/* ---------------------------------------------------------------- Short-lived cookies for the flow */

/** Cookies that carry the PKCE verifier, state and `next` from the start of the flow to the callback. */
export const GOOGLE_COOKIES = {
  next: 'ink-google-next',
  state: 'ink-google-state',
  verifier: 'ink-google-verifier',
} as const

const cookieAttributes = (secure: boolean) =>
  ['Path=/api/users/auth/google', 'HttpOnly', 'SameSite=Lax', secure ? 'Secure' : ''].filter(
    Boolean,
  )

export const setFlowCookie = (headers: Headers, name: string, value: string, secure: boolean) =>
  headers.append(
    'Set-Cookie',
    [
      `${name}=${encodeURIComponent(value)}`,
      ...cookieAttributes(secure),
      `Max-Age=${GOOGLE_OAUTH_COOKIE_MAX_AGE}`,
    ].join('; '),
  )

export const clearFlowCookie = (headers: Headers, name: string, secure: boolean) =>
  headers.append('Set-Cookie', [`${name}=`, ...cookieAttributes(secure), 'Max-Age=0'].join('; '))

/* ---------------------------------------------------------------- Token exchange */

/** What Ink keeps of a Google account: the ID token's claims it needs. */
export type GoogleProfile = {
  email: string
  name: string | null
  /** Google's stable account id (`sub`). An account's email can change, this never does. */
  sub: string
}

/** A JWT's payload, without checking its signature (see {@link exchangeGoogleCode} for why that is fine here). */
const decodeJwtPayload = (jwt: string): Record<string, unknown> | null => {
  const part = jwt.split('.')[1]
  if (!part) return null
  try {
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = Uint8Array.from(json, (char) => char.charCodeAt(0))
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/**
 * Checks an ID token's claims: issued by Google, for this client, not expired, with a verified email. Returns the
 * profile, or `null` when any check fails.
 */
export const profileFromIdToken = (
  idToken: string,
  clientId: string,
  now = Date.now(),
): GoogleProfile | null => {
  const claims = decodeJwtPayload(idToken)
  if (!claims) return null
  const { aud, email, email_verified, exp, iss, name, sub } = claims
  const audiences = Array.isArray(aud) ? aud : [aud]
  if (typeof iss !== 'string' || !GOOGLE_ISSUERS.includes(iss)) return null
  if (!audiences.includes(clientId)) return null
  if (typeof exp !== 'number' || exp * 1000 <= now) return null
  if (email_verified !== true && email_verified !== 'true') return null
  if (typeof sub !== 'string' || !sub || typeof email !== 'string' || !email.includes('@'))
    return null
  return {
    email: email.toLowerCase(),
    name: typeof name === 'string' && name.trim() ? name.trim() : null,
    sub,
  }
}

/**
 * Trades the authorization code for tokens at Google's token endpoint and returns the account's profile from the ID
 * token, or `null` when Google refuses the code or the token fails a check. The ID token comes straight from Google
 * over TLS in exchange for the client secret, so (as Google's OpenID Connect docs say) its signature need not be
 * checked; its claims still are.
 */
export const exchangeGoogleCode = async ({
  code,
  config,
  redirectUri,
  verifier,
}: {
  code: string
  config: GoogleConfig
  redirectUri: string
  verifier: string
}): Promise<GoogleProfile | null> => {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    }),
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    method: 'POST',
  })
  if (!res.ok) return null
  const body = (await res.json().catch(() => null)) as { id_token?: unknown } | null
  return typeof body?.id_token === 'string'
    ? profileFromIdToken(body.id_token, config.clientId)
    : null
}

/* ---------------------------------------------------------------- Usernames */

/**
 * A username made from an email address: its part before the `@`, lowercased, only `a-z 0-9 . _ -`, at most
 * {@link USERNAME_MAX_LENGTH} characters. `user` when nothing is left.
 */
export const usernameBaseFromEmail = (email: string) => {
  const base = (email.split('@')[0] ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, USERNAME_MAX_LENGTH)
  return base || 'user'
}
