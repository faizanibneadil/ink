import { REST_DELETE, REST_GET, REST_PATCH, REST_POST } from '@payloadcms/next/routes'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { Note, User } from '@/payload-types'
import { idOf } from '../helpers/ids'

/*
 * Note owners and guest notes (src/collections/note-access.ts) through Payload's real REST route handler and the
 * local database, as a browser would call `/api/notes`.
 */

const ORIGIN = 'http://localhost:3000'
const RUN = `guest-notes-int-${Date.now()}`
const PASSWORD = 'test1234'

let payload: Payload
const userIds: number[] = []
const noteIds: number[] = []

const handlers = {
  DELETE: REST_DELETE(config),
  GET: REST_GET(config),
  PATCH: REST_PATCH(config),
  POST: REST_POST(config),
}

type Method = keyof typeof handlers
type Call = { body?: unknown; headers?: Record<string, string>; token?: string }

/** Calls Payload's REST route handler like Next.js does for `/api/<path>`. */
const api = async (method: Method, path: string, { body, headers = {}, token }: Call = {}) => {
  const url = new URL(`/api${path}`, ORIGIN)
  const slug = url.pathname.replace(/^\/api\//, '').split('/')
  const request = new Request(url, {
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `JWT ${token}` } : {}),
      ...headers,
    },
    method,
  })
  const res = await handlers[method](request, { params: Promise.resolve({ slug }) })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { body: (await res.json().catch(() => null)) as any, status: res.status }
}

const createUser = async (name: string, role: User['role']) => {
  const username = `${RUN}-${name}`
  const user = (await payload.create({
    collection: 'users',
    data: { email: `${username}@example.com`, password: PASSWORD, role, username },
    overrideAccess: true,
  })) as User
  userIds.push(user.id)
  const login = await api('POST', '/users/login', { body: { password: PASSWORD, username } })
  expect(login.status).toBe(200)
  return { token: login.body.token as string, user }
}

/** A note made by trusted server code (no request user), cleaned up after the run. */
const seedNote = async (slug: string, data: Partial<Note> = {}) => {
  const note = await payload.create({ collection: 'notes', data: { slug, ...data }, overrideAccess: true })
  noteIds.push(note.id)
  return note
}

const stored = (id: number) => payload.findByID({ collection: 'notes', depth: 0, id, overrideAccess: true, showHiddenFields: true })

let admin: { token: string; user: User }
let alice: { token: string; user: User }
let bob: { token: string; user: User }

beforeAll(async () => {
  payload = await getPayload({ config: await config })
  admin = await createUser('admin', 'admin')
  alice = await createUser('alice', 'user')
  bob = await createUser('bob', 'user')
})

afterAll(async () => {
  if (noteIds.length) {
    await payload.delete({ collection: 'notes', overrideAccess: true, where: { id: { in: noteIds } } })
  }
  if (userIds.length) {
    await payload.delete({ collection: 'users', overrideAccess: true, where: { id: { in: userIds } } })
  }
})

describe('Note owners', () => {
  it('a note created by a logged-in user belongs to that user', async () => {
    const res = await api('POST', '/notes', { body: { slug: `${RUN} alice 1` }, token: alice.token })
    expect(res.status).toBe(201)
    noteIds.push(res.body.doc.id)
    expect(idOf(res.body.doc.owner)).toBe(alice.user.id)
    expect(res.body.doc.secret).toBeUndefined()
    expect((await stored(res.body.doc.id)).secret ?? null).toBeNull()
  })

  it('a user cannot pick the owner; an admin can', async () => {
    const byAlice = await api('POST', '/notes', {
      body: { owner: bob.user.id, slug: `${RUN} alice 2` },
      token: alice.token,
    })
    expect(byAlice.status).toBe(201)
    noteIds.push(byAlice.body.doc.id)
    expect(idOf(byAlice.body.doc.owner)).toBe(alice.user.id)

    const byAdmin = await api('POST', '/notes', { body: { owner: bob.user.id, slug: `${RUN} admin for bob` }, token: admin.token })
    expect(byAdmin.status).toBe(201)
    noteIds.push(byAdmin.body.doc.id)
    expect(idOf(byAdmin.body.doc.owner)).toBe(bob.user.id)
  })

  // A readable note someone may not change: 403 (Payload's answer when the note exists but access says no)
  it('a user edits and deletes only their own notes; an admin edits all notes', async () => {
    const note = await seedNote(`${RUN} owned by alice`, { owner: alice.user.id })

    expect((await api('PATCH', `/notes/${note.id}`, { body: { coverPosition: 10 }, token: bob.token })).status).toBe(403)
    expect((await api('DELETE', `/notes/${note.id}`, { token: bob.token })).status).toBe(403)
    expect((await api('PATCH', `/notes/${note.id}`, { body: { coverPosition: 20 }, token: alice.token })).status).toBe(200)
    expect((await api('PATCH', `/notes/${note.id}`, { body: { coverPosition: 30 }, token: admin.token })).status).toBe(200)
    expect((await stored(note.id)).coverPosition).toBe(30)

    // The owner cannot hand the note to someone else
    await api('PATCH', `/notes/${note.id}`, { body: { owner: bob.user.id }, token: alice.token })
    expect(idOf((await stored(note.id)).owner)).toBe(alice.user.id)

    expect((await api('DELETE', `/notes/${note.id}`, { token: alice.token })).status).toBe(200)
  })

  it('a note with no owner: admins only', async () => {
    const note = await seedNote(`${RUN} no owner`)
    expect(note.owner ?? null).toBeNull()
    expect((await api('PATCH', `/notes/${note.id}`, { body: { coverPosition: 10 }, token: alice.token })).status).toBe(403)
    expect((await api('PATCH', `/notes/${note.id}`, { body: { coverPosition: 10 }, token: admin.token })).status).toBe(200)
  })

  it('every non-guest note stays publicly readable', async () => {
    const note = await seedNote(`${RUN} public`, { owner: alice.user.id })
    const res = await api('GET', `/notes/${note.id}`)
    expect(res.status).toBe(200)
    expect(res.body.id).toBe(note.id)
  })

  it('deleting a user keeps their notes, with no owner', async () => {
    const carol = await createUser('carol', 'user')
    const note = await seedNote(`${RUN} owned by carol`, { owner: carol.user.id })
    await payload.delete({ collection: 'users', id: carol.user.id, overrideAccess: true })
    expect((await stored(note.id)).owner ?? null).toBeNull()
  })
})
