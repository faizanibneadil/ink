import { REST_GET, REST_POST } from '@payloadcms/next/routes'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, expect, it } from 'vitest'

import { LOGIN_DURATION } from '@/constants'
import config from '@/payload.config'

/* How long a password login lasts, and that logging out ends it on the server (a Google one: google-sign-in). */

const ORIGIN = 'http://localhost:3000'
const account = { password: 'pass-1234', username: `login-int-${Date.now()}` }
const handlers = { GET: REST_GET(config), POST: REST_POST(config) }

let payload: Payload

const api = (method: keyof typeof handlers, action: string, cookie?: string, body?: unknown) =>
  handlers[method](
    new Request(`${ORIGIN}/api/users/${action}`, {
      body: body ? JSON.stringify(body) : undefined,
      headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...(cookie && { Cookie: cookie }) },
      method,
    }),
    { params: Promise.resolve({ slug: ['users', action] }) },
  )

const logIn = async () => {
  const line = (await api('POST', 'login', undefined, account)).headers
    .getSetCookie()
    .find((value) => value.startsWith('payload-token='))!
  return { cookie: line.split(';')[0]!, expires: Date.parse(/Expires=([^;]+)/.exec(line)![1]!) }
}

const me = async (cookie: string) =>
  (await (await api('GET', 'me', cookie)).json()) as { exp?: number; user: { id: number } | null }

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  await payload.create({ collection: 'users', data: { ...account, role: 'user' }, overrideAccess: true })
})

afterAll(async () => {
  await payload.delete({
    collection: 'users',
    overrideAccess: true,
    where: { username: { equals: account.username } },
  })
})

it('a login lasts 30 days: the cookie, its token and the session', async () => {
  const { cookie, expires } = await logIn()
  const { exp, user } = await me(cookie)
  const { docs } = await payload.db.find<{ sessions: { expiresAt: string }[] }>({
    collection: 'users',
    where: { id: { equals: user!.id } },
  })
  const ends = [expires, exp! * 1000, Date.parse(docs[0]!.sessions.at(-1)!.expiresAt)]
  for (const end of ends) {
    expect(Math.abs(end - Date.now() - LOGIN_DURATION * 1000)).toBeLessThan(60_000)
  }
})

it('after logging out, a copy of the cookie is worth nothing; other devices stay logged in', async () => {
  const [here, elsewhere] = [await logIn(), await logIn()]
  expect((await api('POST', 'logout', here.cookie)).status).toBe(200)
  expect((await me(here.cookie)).user).toBeNull()
  expect((await me(elsewhere.cookie)).user).not.toBeNull()
  // The website takes this answer for "already logged out"
  expect((await api('POST', 'logout', here.cookie)).status).toBe(400)
})
