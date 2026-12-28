import { REST_GET, REST_PATCH, REST_POST } from '@payloadcms/next/routes'
import { getPayload, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { GOOGLE_TOKEN_URL, LOGIN_DURATION } from '@/constants'
import config from '@/payload.config'
import { GOOGLE_COOKIES, profileFromIdToken, usernameBaseFromEmail } from '@/utilities/google-oauth'
import { safeNext } from '@/utilities/safe-next'

/*
 * Sign in with Google (src/collections/users/google-auth.ts) through Payload's real REST route handler and the local
 * database. Google's token endpoint is stubbed; everything else is real.
 */

const ORIGIN = 'http://localhost:3000'
const RUN = `google-int-${Date.now()}`
const CLIENT_ID = 'test-client.apps.googleusercontent.com'

let payload: Payload
const restGet = REST_GET(config)

const b64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

/** An ID token as Google's token endpoint returns it (the signature is not checked, see google-oauth.ts). */
const idToken = (claims: Record<string, unknown>) =>
  `${b64url({ alg: 'RS256' })}.${b64url({
    aud: CLIENT_ID,
    email_verified: true,
    exp: Math.floor(Date.now() / 1000) + 3600,
    iss: 'https://accounts.google.com',
    ...claims,
  })}.sig`

const get = async (path: string, cookie?: string, headers: Record<string, string> = {}) => {
  const url = new URL(`/api${path}`, ORIGIN)
  const slug = url.pathname.replace(/^\/api\//, '').split('/')
  return restGet(
    new Request(url, { headers: { ...(cookie ? { Cookie: cookie } : {}), ...headers } }),
    {
      params: Promise.resolve({ slug }),
    },
  )
}

const setCookies = (res: Response) => res.headers.getSetCookie()

/** Starts a sign-in and returns the state and the cookies the callback needs. */
const start = async (next = '/my-note') => {
  const res = await get(`/users/auth/google?next=${encodeURIComponent(next)}`)
  expect(res.status).toBe(302)
  const location = new URL(res.headers.get('Location')!)
  const cookie = setCookies(res)
    .map((line) => line.split(';')[0])
    .join('; ')
  return { cookie, location, state: location.searchParams.get('state')! }
}

/** Stubs Google's token endpoint to answer with an ID token for these claims. */
const stubGoogle = (claims: Record<string, unknown> | null) => {
  const realFetch = globalThis.fetch
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    if (String(input) !== GOOGLE_TOKEN_URL) return realFetch(input, init)
    if (!claims) return Response.json({ error: 'invalid_grant' }, { status: 400 })
    return Response.json({ access_token: 'x', id_token: idToken(claims) })
  })
}

/** The whole flow for a Google account: start, come back with a code, return the callback's response. */
const signIn = async (claims: Record<string, unknown> | null, next?: string) => {
  const { cookie, state } = await start(next)
  stubGoogle(claims)
  return get(`/users/auth/google/callback?code=abc&state=${state}`, cookie)
}

const usersBySub = (sub: string) =>
  payload.find({ collection: 'users', overrideAccess: true, where: { googleId: { equals: sub } } })

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  process.env.GOOGLE_CLIENT_ID = CLIENT_ID
  process.env.GOOGLE_CLIENT_SECRET = 'test-secret'
  // Not the first user (who always becomes an admin, src/collections/Users.ts)
  await payload.create({
    collection: 'users',
    data: {
      email: `${RUN}-seed@example.com`,
      role: 'user',
      password: 'pass-1234',
      username: `${RUN}-seed`,
    },
    overrideAccess: true,
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

afterAll(async () => {
  delete process.env.GOOGLE_CLIENT_ID
  delete process.env.GOOGLE_CLIENT_SECRET
  await payload.delete({
    collection: 'users',
    overrideAccess: true,
    where: { email: { like: RUN } },
  })
})

describe('helpers', () => {
  it('makes usernames from emails', () => {
    expect(usernameBaseFromEmail('Faizan.Adil+ink@gmail.com')).toBe('faizan.adilink')
    expect(usernameBaseFromEmail('__@x.com')).toBe('user')
    expect(usernameBaseFromEmail(`${'a'.repeat(50)}@x.com`)).toHaveLength(30)
  })

  it('only follows paths on this site', () => {
    expect(safeNext('/abc')).toBe('/abc')
    expect(safeNext('//evil.com')).toBe('/')
    expect(safeNext('https://evil.com')).toBe('/')
    expect(safeNext('/\\evil.com')).toBe('/')
    expect(safeNext(null)).toBe('/')
  })

  it('checks the ID token claims', () => {
    const base = { email: 'a@b.com', sub: '1' }
    expect(profileFromIdToken(idToken(base), CLIENT_ID)).toEqual({
      email: 'a@b.com',
      name: null,
      sub: '1',
    })
    expect(profileFromIdToken(idToken({ ...base, aud: 'other' }), CLIENT_ID)).toBeNull()
    expect(profileFromIdToken(idToken({ ...base, iss: 'evil.com' }), CLIENT_ID)).toBeNull()
    expect(profileFromIdToken(idToken({ ...base, email_verified: false }), CLIENT_ID)).toBeNull()
    expect(profileFromIdToken(idToken({ ...base, exp: 1 }), CLIENT_ID)).toBeNull()
    expect(profileFromIdToken('not-a-jwt', CLIENT_ID)).toBeNull()
  })
})

describe('GET /api/users/auth/google', () => {
  it('sends the browser to Google with PKCE and a state, and keeps them in cookies', async () => {
    const { cookie, location } = await start('/my-note')
    expect(location.origin + location.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(location.searchParams.get('client_id')).toBe(CLIENT_ID)
    expect(location.searchParams.get('code_challenge_method')).toBe('S256')
    expect(location.searchParams.get('redirect_uri')).toBe(
      `${ORIGIN}/api/users/auth/google/callback`,
    )
    expect(location.searchParams.get('scope')).toBe('openid email profile')
    expect(cookie).toContain(`${GOOGLE_COOKIES.verifier}=`)
    expect(cookie).toContain(`${GOOGLE_COOKIES.state}=`)
    expect(cookie).toContain(`${GOOGLE_COOKIES.next}=%2Fmy-note`)
  })

  it('goes back to the login page when Google is not set up', async () => {
    const id = process.env.GOOGLE_CLIENT_ID
    delete process.env.GOOGLE_CLIENT_ID
    const res = await get('/users/auth/google')
    process.env.GOOGLE_CLIENT_ID = id
    expect(res.headers.get('Location')).toBe(`${ORIGIN}/login?error=google_not_configured`)
  })
})

describe('GET /api/users/auth/google/callback', () => {
  it('creates a user for a new Google account, logs them in and goes to next', async () => {
    const sub = `${RUN}-new`
    const res = await signIn(
      { email: `${RUN}.New@Example.com`, name: 'New Person', sub },
      '/my-note',
    )
    expect(res.status).toBe(302)
    expect(res.headers.get('Location')).toBe(`${ORIGIN}/my-note`)
    const token = setCookies(res)
      .find((line) => line.startsWith('payload-token='))
      ?.split(';')[0]
    expect(token).toBeTruthy()

    const { docs } = await usersBySub(sub)
    expect(docs).toHaveLength(1)
    expect(docs[0]).toMatchObject({
      email: `${RUN}.new@example.com`,
      name: 'New Person',
      role: 'user',
    })
    expect(docs[0].username).toBe(usernameBaseFromEmail(`${RUN}.new@example.com`))

    // The cookie is a real Payload login
    const me = await get('/users/me', token, { Origin: ORIGIN })
    const session = (await me.json()) as { exp: number; user?: { id: number } }
    expect(session.user?.id).toBe(docs[0].id)
    // It lasts as long as a password login
    expect(Math.abs(session.exp - Date.now() / 1000 - LOGIN_DURATION)).toBeLessThan(60)
  })

  it('signs the same Google account in to the same user, and gives a second account a free username', async () => {
    const sub = `${RUN}-same`
    const email = `${RUN}-same@example.com`
    await signIn({ email, sub })
    vi.restoreAllMocks()
    await signIn({ email, sub })
    expect((await usersBySub(sub)).totalDocs).toBe(1)

    vi.restoreAllMocks()
    const other = `${RUN}-same-2`
    // Same part before the @, other domain: the username gets a number
    await signIn({ email: `${RUN}-same@other.example.com`, sub: other })
    const [user] = (await usersBySub(other)).docs
    expect(user.username).toBe(`${usernameBaseFromEmail(email)}2`)
  })

  it('links an existing user with the same email, and refuses a second Google account for it', async () => {
    const email = `${RUN}-existing@example.com`
    const existing = await payload.create({
      collection: 'users',
      data: { email, role: 'user', password: 'pass-1234', username: `${RUN}-existing` },
      overrideAccess: true,
    })
    const res = await signIn({ email, sub: `${RUN}-link` })
    expect(res.headers.get('Location')).toBe(`${ORIGIN}/my-note`)
    const [linked] = (await usersBySub(`${RUN}-link`)).docs
    expect(linked.id).toBe(existing.id)

    vi.restoreAllMocks()
    const conflict = await signIn({ email, sub: `${RUN}-intruder` })
    expect(conflict.headers.get('Location')).toBe(
      `${ORIGIN}/login?error=google_account_conflict&next=%2Fmy-note`,
    )
  })

  it('refuses a wrong state, a refused code and a cancelled consent', async () => {
    const { cookie } = await start()
    stubGoogle({ email: `${RUN}-x@example.com`, sub: `${RUN}-x` })
    const wrongState = await get('/users/auth/google/callback?code=abc&state=forged', cookie)
    expect(wrongState.headers.get('Location')).toContain('/login?error=google_failed')
    const noCookies = await get('/users/auth/google/callback?code=abc&state=forged')
    expect(noCookies.headers.get('Location')).toContain('/login?error=google_failed')
    expect((await usersBySub(`${RUN}-x`)).totalDocs).toBe(0)

    vi.restoreAllMocks()
    const refused = await signIn(null)
    expect(refused.headers.get('Location')).toContain('/login?error=google_failed')

    const cancelled = await get(
      '/users/auth/google/callback?error=access_denied',
      (await start()).cookie,
    )
    expect(cancelled.headers.get('Location')).toContain('/login?error=google_cancelled')
    // The flow's cookies are cleared either way
    expect(setCookies(cancelled).filter((line) => line.includes('Max-Age=0'))).toHaveLength(3)
  })

  it('does not let a user set their own googleId', async () => {
    const user = await payload.create({
      collection: 'users',
      data: {
        email: `${RUN}-self@example.com`,
        role: 'user',
        password: 'pass-1234',
        username: `${RUN}-self`,
      },
      overrideAccess: true,
    })
    const updated = await payload.update({
      collection: 'users',
      data: { googleId: 'someone-else' },
      id: user.id,
      overrideAccess: false,
      user: { ...user, collection: 'users' },
    })
    expect(updated.googleId ?? null).toBeNull()
  })

  it('lets only an admin change an email, so nobody can block another person’s Google sign-in', async () => {
    const victim = `${RUN}-victim@example.com`
    const password = 'pass-1234'
    const makeUser = async (name: string, role: 'admin' | 'user') => {
      const user = await payload.create({
        collection: 'users',
        data: { email: `${RUN}-${name}@example.com`, password, role, username: `${RUN}-${name}` },
        overrideAccess: true,
      })
      const { token } = await payload.login({
        collection: 'users',
        data: { password, username: `${RUN}-${name}` },
      })
      return { id: user.id, token }
    }
    /** A real REST request as the user with this login token (or as nobody). */
    const send = (
      method: 'PATCH' | 'POST',
      slug: string[],
      data: Record<string, unknown>,
      token?: string,
    ) =>
      (method === 'PATCH' ? REST_PATCH : REST_POST)(config)(
        new Request(`${ORIGIN}/api/${slug.join('/')}`, {
          body: JSON.stringify(data),
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `JWT ${token}` } : {}),
          },
          method,
        }),
        { params: Promise.resolve({ slug }) },
      )
    const stored = (id: number) =>
      payload.findByID({ collection: 'users', id, overrideAccess: true })

    const attacker = await makeUser('attacker', 'user')
    const admin = await makeUser('admin', 'admin')

    // The user's other fields still save; the email stays
    const own = await send(
      'PATCH',
      ['users', String(attacker.id)],
      { email: victim, name: 'Renamed' },
      attacker.token,
    )
    expect(own.status).toBe(200)
    expect(await stored(attacker.id)).toMatchObject({
      email: `${RUN}-attacker@example.com`,
      name: 'Renamed',
    })

    // Nor can anyone register the address through the API: signed out, signed in, or as "the first user"
    const signUp = { email: victim, password, username: `${RUN}-signup` }
    expect((await send('POST', ['users'], signUp)).status).toBe(403)
    expect((await send('POST', ['users'], signUp, attacker.token)).status).toBe(403)
    expect((await send('POST', ['users', 'first-register'], signUp)).status).toBe(403)

    // So the address' owner still gets their own new account from Google
    const res = await signIn({ email: victim, sub: `${RUN}-victim` })
    expect(res.headers.get('Location')).toBe(`${ORIGIN}/my-note`)
    const [created] = (await usersBySub(`${RUN}-victim`)).docs
    expect(created.id).not.toBe(attacker.id)
    expect(created.email).toBe(victim)

    // An admin can change it
    const byAdmin = await send(
      'PATCH',
      ['users', String(attacker.id)],
      { email: `${RUN}-changed@example.com` },
      admin.token,
    )
    expect(byAdmin.status).toBe(200)
    expect((await stored(attacker.id)).email).toBe(`${RUN}-changed@example.com`)
  })
})
