import { GRAPHQL_POST, REST_PATCH, REST_POST } from '@payloadcms/next/routes'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

import { visitorOf } from '@/collections/note-limits'
import { NOTE_SECRET_HEADER } from '@/constants'
import config from '@/payload.config'

/*
 * How often notes may be created and saved (src/collections/note-limits.ts), through Payload's real route handlers and
 * wrangler's local rate limiters, with the numbers of wrangler.jsonc.
 */

vi.setConfig({ testTimeout: 60_000 })

const ORIGIN = 'http://localhost:3000'
const RUN = `note-limits-int-${Date.now()}`
const handlers = { PATCH: REST_PATCH(config), POST: REST_POST(config) }
// The limiters start empty in every run, so fixed addresses are fine
const IP = '203.0.113.1'

let payload: Payload
let userId: number
let userToken: string

const api = async (
  method: keyof typeof handlers,
  path: string,
  { body, ip, secret, token }: { body: unknown; ip?: string; secret?: string; token?: string },
) => {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (ip) headers.set('cf-connecting-ip', ip)
  if (secret) headers.set(NOTE_SECRET_HEADER, secret)
  if (token) headers.set('Authorization', `JWT ${token}`)
  const request = new Request(new URL(`/api${path}`, ORIGIN), {
    body: JSON.stringify(body),
    headers,
    method,
  })
  const slug = path.slice(1).split('/')
  const res = await handlers[method](request, { params: Promise.resolve({ slug }) })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { body: (await res.json()) as any, status: res.status }
}

const create = (options: { ip?: string; token?: string }) =>
  api('POST', '/notes', { body: { title: RUN }, ...options })

const times = async <T>(count: number, run: () => Promise<T>) => {
  const results: T[] = []
  for (let i = 0; i < count; i++) results.push(await run())
  return results
}

/** wrangler's limiters count per clock minute: start a test only when it can end in the same one. */
const sameMinute = async (seconds: number) => {
  const left = 60 - ((Date.now() / 1000) % 60)
  if (left < seconds) await new Promise((resolve) => setTimeout(resolve, left * 1000 + 50))
}

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  const user = await payload.create({
    collection: 'users',
    data: { email: `${RUN}@example.com`, password: 'test1234', role: 'user', username: RUN },
    overrideAccess: true,
  })
  userId = user.id
  const login = await api('POST', '/users/login', { body: { password: 'test1234', username: RUN } })
  userToken = login.body.token
})

afterAll(async () => {
  await payload.delete({
    collection: 'notes',
    overrideAccess: true,
    where: { title: { equals: RUN } },
  })
  await payload.delete({ collection: 'users', id: userId, overrideAccess: true })
})

it('a guest creates 5 notes a minute; the next is refused with a message, GraphQL too', async () => {
  await sameMinute(10)
  const made = await times(5, () => create({ ip: IP }))
  expect(made.map(({ status }) => status)).toEqual([201, 201, 201, 201, 201])

  const refused = await create({ ip: IP })
  expect(refused.status).toBe(429)
  expect(refused.body.errors[0].message).toContain('Too many new notes')

  const graphql = await GRAPHQL_POST(config)(
    new Request(new URL('/api/graphql', ORIGIN), {
      body: JSON.stringify({ query: 'mutation { createNote(data: { id: "aaaaaaaaaaa", title: "x" }) { id } }' }),
      headers: { 'cf-connecting-ip': IP, 'Content-Type': 'application/json' },
      method: 'POST',
    }),
  )
  expect(JSON.stringify(await graphql.json())).toContain('Too many new notes')

  expect((await create({ ip: '203.0.113.2' })).status).toBe(201)
  expect((await create({ ip: IP, token: userToken })).status).toBe(201)
})

it('a user is refused after 20 notes a minute, from any address', async () => {
  await sameMinute(10)
  // The test above may have made one in this minute
  await times(20, () => create({ ip: '203.0.113.3', token: userToken }))
  expect((await create({ ip: '203.0.113.4', token: userToken })).status).toBe(429)
})

it("a guest's note is saved up to 120 times a minute, without holding back another note of that address", async () => {
  await sameMinute(20)
  const ip = '203.0.113.5'
  const [one, two] = (await times(2, () => create({ ip }))).map(({ body }) => body.doc)
  const save = ({ id, secret }: { id: string; secret: string }) =>
    api('PATCH', `/notes/${id}`, { body: { title: RUN }, ip, secret })

  const saves = await times(120, () => save(one))
  expect(saves.every(({ status }) => status === 200)).toBe(true)
  const refused = await save(one)
  expect(refused.status).toBe(429)
  expect(refused.body.errors[0].message).toContain('Too many saves')
  expect((await save(two)).status).toBe(200)
})

it('trusted server code and requests from outside Cloudflare are not limited', async () => {
  const made = await times(7, () => create({}))
  expect(made.every(({ status }) => status === 201)).toBe(true)
})

it('an IPv6 visitor is their /64, however the address is written', () => {
  expect(visitorOf('203.0.113.1')).toBe('203.0.113.1')
  expect(visitorOf('2001:db8:0:1:aaaa::1')).toBe('2001:db8:0:1')
  expect(visitorOf('2001:0DB8:0000:0001:bbbb:cccc:dddd:eeee')).toBe('2001:db8:0:1')
  expect(visitorOf('2001:db8::1')).toBe('2001:db8:0:0')
  expect(visitorOf('::1')).toBe('0:0:0:0')
})
