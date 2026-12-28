import { textHash } from '@ink/editor/text-hash'
import { GRAPHQL_POST, REST_DELETE, REST_GET, REST_PATCH, REST_POST } from '@payloadcms/next/routes'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { NOTE_SECRET_HEADER } from '@/constants'
import config from '@/payload.config'
import type { Note, User } from '@/payload-types'
import { newNoteId, NOTE_ID_PATTERN } from '@/utilities/note-id'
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
const noteIds: string[] = []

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

const graphqlPost = GRAPHQL_POST(config)

/** Calls Payload's GraphQL route handler (`/api/graphql`). */
const graphql = async (query: string, headers: Record<string, string> = {}) => {
  const request = new Request(new URL('/api/graphql', ORIGIN), {
    body: JSON.stringify({ query }),
    headers: { 'Content-Type': 'application/json', ...headers },
    method: 'POST',
  })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (await (await graphqlPost(request)).json()) as any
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
const seedNote = async (title: string, data: Partial<Note> = {}) => {
  const note = await payload.create({
    collection: 'notes',
    data: { title, ...data },
    overrideAccess: true,
  })
  noteIds.push(note.id)
  return note
}

const stored = (id: string) =>
  payload.findByID({
    collection: 'notes',
    depth: 0,
    id,
    overrideAccess: true,
    showHiddenFields: true,
  })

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
  // One at a time: a bulk delete of many ids exceeds D1's limit on SQL variables
  for (const id of noteIds) {
    await payload.delete({ collection: 'notes', id, overrideAccess: true }).catch(() => {})
  }
  for (const id of userIds) {
    await payload.delete({ collection: 'users', id, overrideAccess: true }).catch(() => {})
  }
})

describe('Note owners', () => {
  it('a note created by a logged-in user belongs to that user', async () => {
    const res = await api('POST', '/notes', {
      body: { title: `${RUN} alice 1` },
      token: alice.token,
    })
    expect(res.status).toBe(201)
    noteIds.push(res.body.doc.id)
    expect(idOf(res.body.doc.owner)).toBe(alice.user.id)
    expect(res.body.doc.secret).toBeUndefined()
    expect((await stored(res.body.doc.id)).secret ?? null).toBeNull()
  })

  it('a user cannot pick the owner; an admin can', async () => {
    const byAlice = await api('POST', '/notes', {
      body: { owner: bob.user.id, title: `${RUN} alice 2` },
      token: alice.token,
    })
    expect(byAlice.status).toBe(201)
    noteIds.push(byAlice.body.doc.id)
    expect(idOf(byAlice.body.doc.owner)).toBe(alice.user.id)

    const byAdmin = await api('POST', '/notes', {
      body: { owner: bob.user.id, title: `${RUN} admin for bob` },
      token: admin.token,
    })
    expect(byAdmin.status).toBe(201)
    noteIds.push(byAdmin.body.doc.id)
    expect(idOf(byAdmin.body.doc.owner)).toBe(bob.user.id)
  })

  it('a user edits and deletes only their own notes; an admin edits all notes', async () => {
    const note = await seedNote(`${RUN} owned by alice`, { owner: alice.user.id })

    expect(
      (await api('PATCH', `/notes/${note.id}`, { body: { title: '10' }, token: bob.token }))
        .status,
    ).toBe(403)
    expect((await api('DELETE', `/notes/${note.id}`, { token: bob.token })).status).toBe(403)
    expect(
      (await api('PATCH', `/notes/${note.id}`, { body: { title: '20' }, token: alice.token }))
        .status,
    ).toBe(200)
    expect(
      (await api('PATCH', `/notes/${note.id}`, { body: { title: '30' }, token: admin.token }))
        .status,
    ).toBe(200)
    expect((await stored(note.id)).title).toBe('30')

    // The owner cannot hand the note to someone else
    await api('PATCH', `/notes/${note.id}`, { body: { owner: bob.user.id }, token: alice.token })
    expect(idOf((await stored(note.id)).owner)).toBe(alice.user.id)

    expect((await api('DELETE', `/notes/${note.id}`, { token: alice.token })).status).toBe(200)
  })

  it('a note with no owner: admins only', async () => {
    const note = await seedNote(`${RUN} no owner`)
    expect(note.owner ?? null).toBeNull()
    expect(
      (await api('PATCH', `/notes/${note.id}`, { body: { title: '10' }, token: alice.token }))
        .status,
    ).toBe(403)
    expect(
      (await api('PATCH', `/notes/${note.id}`, { body: { title: '10' }, token: admin.token }))
        .status,
    ).toBe(200)
  })

  it('a new note is Private: only its owner and admins read it', async () => {
    const created = await api('POST', '/notes', {
      body: { title: `${RUN} mine` },
      token: alice.token,
    })
    const { id, visibility } = created.body.doc
    noteIds.push(id)
    expect(visibility).toBe('private')
    for (const [token, status] of [
      [undefined, 404],
      [bob.token, 404],
      [alice.token, 200],
      [admin.token, 200],
    ] as const) {
      expect((await api('GET', `/notes/${id}`, { token })).status).toBe(status)
    }
  })

  it('Link: opens at its link (its id), and is in no list; there is no Public', async () => {
    const note = await seedNote(`${RUN} shared`, { owner: alice.user.id })
    const share = (visibility: string, token?: string) =>
      api('PATCH', `/notes/${note.id}`, { body: { visibility }, token })
    /** What a stranger gets: by the link, in a list (refused), and through GraphQL (a list, then by id). */
    const seen = async () => {
      const query = `{ Notes(where: { id: { equals: "${note.id}" } }) { docs { id } } }`
      const link = await api('GET', `/notes/${note.id}`)
      expect(link.body?.secret).toBeUndefined()
      return [
        link.status,
        (await api('GET', `/notes?where[id][equals]=${note.id}`)).status,
        (await graphql(query)).data.Notes,
        (await graphql(`{ Note(id: "${note.id}") { id } }`)).data.Note?.id ?? null,
      ]
    }
    expect((await share('link')).status).toBe(403)
    expect((await share('link', bob.token)).status).toBe(403)
    expect(await seen()).toEqual([404, 403, null, null])

    expect((await share('link', alice.token)).status).toBe(200)
    expect(await seen()).toEqual([200, 403, null, note.id])

    // Capital and small letters are different ids
    const other = note.id.replace(/[a-z]/i, (c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()))
    expect((await api('GET', `/notes/${other}`)).status).toBe(404)

    expect((await share('public', alice.token)).status).toBe(400)
    expect(await seen()).toEqual([200, 403, null, note.id])
    await share('private', alice.token)
    expect(await seen()).toEqual([404, 403, null, null])
  })

  it('deleting a user keeps their notes, with no owner', async () => {
    const carol = await createUser('carol', 'user')
    const note = await seedNote(`${RUN} owned by carol`, { owner: carol.user.id })
    await payload.delete({ collection: 'users', id: carol.user.id, overrideAccess: true })
    expect((await stored(note.id)).owner ?? null).toBeNull()
  })
})

describe('Guest notes', () => {
  const asGuest = (secret: string) => ({ [NOTE_SECRET_HEADER]: secret })
  const WRONG = 'f'.repeat(40)

  /** Creates a guest note over REST, with no login. */
  const createGuestNote = async (body: Record<string, unknown> = {}) => {
    const res = await api('POST', '/notes', { body })
    expect(res.status).toBe(201)
    noteIds.push(res.body.doc.id)
    return {
      id: res.body.doc.id as string,
      secret: res.body.doc.secret as string,
      doc: res.body.doc,
    }
  }

  it('a visitor who is not logged in creates a note and gets its secret once', async () => {
    const { doc, id, secret } = await createGuestNote({ title: `${RUN} guest 1` })
    expect(secret).toMatch(/^[0-9a-f]{40}$/)
    expect(doc.owner ?? null).toBeNull()
    const note = await stored(id)
    expect(note.secret).toBe(secret)
    expect(note.owner ?? null).toBeNull()
  })

  it('a guest cannot set the owner or the secret', async () => {
    const { doc, id, secret } = await createGuestNote({
      owner: alice.user.id,
      secret: WRONG,
      title: `${RUN} guest sets`,
    })
    expect(doc.owner ?? null).toBeNull()
    expect(secret).not.toBe(WRONG)
    expect(await stored(id)).toMatchObject({ secret, visibility: 'private' })
  })

  it('a guest shares their note without logging in; a stranger cannot, and never gets the secret', async () => {
    const { id, secret } = await createGuestNote({ title: `${RUN} guest shares` })
    const share = (visibility: string, headers = {}) =>
      api('PATCH', `/notes/${id}`, { body: { visibility }, headers })
    /** What a stranger gets at the note's link. */
    const seen = async () => {
      const link = await api('GET', `/notes/${id}`)
      expect(link.body.secret).toBeUndefined()
      return link.status
    }
    expect((await share('link')).status).toBe(403)
    expect((await share('link', asGuest(WRONG))).status).toBe(403)
    expect(await seen()).toBe(404)

    expect((await share('link', asGuest(secret))).status).toBe(200)
    expect(await seen()).toBe(200)
    // Shared is for reading only
    expect((await api('PATCH', `/notes/${id}`, { body: { title: 'x' } })).status).toBe(403)

    await share('private', asGuest(secret))
    expect(await seen()).toBe(404)
  })

  it('with the secret header the guest reads, changes and deletes the note', async () => {
    const { id, secret } = await createGuestNote({ title: `${RUN} guest crud` })

    const read = await api('GET', `/notes/${id}`, { headers: asGuest(secret) })
    expect(read.status).toBe(200)
    expect(read.body.secret).toBeUndefined()

    const changed = await api('PATCH', `/notes/${id}`, {
      body: { title: '15' },
      headers: asGuest(secret),
    })
    expect(changed.status).toBe(200)
    expect(changed.body.doc.title).toBe('15')
    expect(changed.body.doc.secret).toBeUndefined()

    // Still a guest note: the secret cannot be changed or cleared through the API
    await api('PATCH', `/notes/${id}`, {
      body: { owner: alice.user.id, secret: null },
      headers: asGuest(secret),
    })
    const after = await stored(id)
    expect(after.secret).toBe(secret)
    expect(after.owner ?? null).toBeNull()

    expect((await api('DELETE', `/notes/${id}`, { headers: asGuest(secret) })).status).toBe(200)
    expect(
      (
        await payload.find({
          collection: 'notes',
          overrideAccess: true,
          where: { id: { equals: id } },
        })
      ).totalDocs,
    ).toBe(0)
  })

  it('a wrong or missing secret finds nothing, and does not tell whether the note exists', async () => {
    const { id, secret } = await createGuestNote({ title: `${RUN} guest private` })
    const missing = newNoteId()
    // Reads: 404. Changes: 403 (Payload's answer when access allows only some notes), the same for a note that exists
    // and one that does not.
    for (const headers of [
      {},
      asGuest(WRONG),
      asGuest('not-a-secret'),
      asGuest(secret.toUpperCase()),
    ]) {
      for (const target of [id, missing]) {
        expect((await api('GET', `/notes/${target}`, { headers })).status).toBe(404)
        expect(
          (await api('PATCH', `/notes/${target}`, { body: { title: '1' }, headers })).status,
        ).toBe(403)
        expect((await api('DELETE', `/notes/${target}`, { headers })).status).toBe(403)
      }
    }
    // Logged in is not enough either
    expect((await api('GET', `/notes/${id}`, { token: alice.token })).status).toBe(404)
    expect(
      (await api('PATCH', `/notes/${id}`, { body: { title: '1' }, token: alice.token }))
        .status,
    ).toBe(403)
    expect((await stored(id)).title).not.toBe('1')
  })

  it('the secret is not accepted as a ?secret= query parameter (it would end up in Workers Logs)', async () => {
    const { id, secret } = await createGuestNote({ title: `${RUN} guest query` })
    expect((await api('GET', `/notes/${id}?secret=${secret}`)).status).toBe(404)
  })

  it('notes are not listed, Link ones too, except to admins and to the holder of the secret', async () => {
    const { id, secret } = await createGuestNote({ title: `${RUN} guest listed` })
    const linkNote = await seedNote(`${RUN} listed link`, { visibility: 'link' })
    const where = `where[id][in]=${id},${linkNote.id}`
    const ids = async (call: Call) =>
      ((await api('GET', `/notes?${where}`, call)).body.docs as Note[]).map((d) => d.id).sort()

    for (const call of [{}, { headers: asGuest(WRONG.slice(1)) }]) {
      expect((await api('GET', `/notes?${where}`, call)).status).toBe(403)
    }
    expect(await ids({ token: alice.token })).toEqual([])
    expect(await ids({ headers: asGuest(WRONG) })).toEqual([])
    expect(await ids({ headers: asGuest(secret) })).toEqual([id])
    expect(await ids({ token: admin.token })).toEqual([id, linkNote.id].sort())
  })

  it('nobody can query or read the secret field, admins included', async () => {
    const { secret } = await createGuestNote({ title: `${RUN} guest probe` })
    for (const call of [{ token: alice.token }, { token: admin.token }] as Call[]) {
      const res = await api('GET', `/notes?where[secret][equals]=${secret}`, call)
      expect(res.status).toBe(400)
      const prefix = await api('GET', `/notes?where[secret][like]=${secret.slice(0, 4)}`, call)
      expect(prefix.status).toBe(400)
    }
    expect((await api('GET', `/notes?where[secret][equals]=${secret}`)).status).toBe(403)
    const list = await api('GET', '/notes?limit=100', { token: admin.token })
    expect(list.status).toBe(200)
    expect((list.body.docs as Note[]).every((doc) => doc.secret === undefined)).toBe(true)
  })

  it('GraphQL: guest notes stay private and the secret is never returned', async () => {
    const { id, secret } = await createGuestNote({ title: `${RUN} guest graphql` })
    const query = `{ Notes(where: { id: { equals: "${id}" } }) { docs { id secret } } }`
    expect((await graphql(query)).data.Notes).toBeNull()
    expect((await graphql(query, asGuest(secret))).data.Notes.docs).toEqual([{ id, secret: null }])
  })

  it("a logged-in user who holds a guest note's secret can change it", async () => {
    const { id, secret } = await createGuestNote({ title: `${RUN} guest then login` })
    const res = await api('PATCH', `/notes/${id}`, {
      body: { title: '70' },
      headers: asGuest(secret),
      token: bob.token,
    })
    expect(res.status).toBe(200)
    expect((await stored(id)).owner ?? null).toBeNull()
  })

  it('notes created by server code with no user are ordinary notes, not guest notes', async () => {
    const note = await seedNote(`${RUN} server note`)
    expect((await stored(note.id)).secret ?? null).toBeNull()
  })
})

describe('Note ids', () => {
  it('notes with the same title get different ids of 11 letters and numbers', async () => {
    const title = `${RUN} Shopping list`
    const made = [
      await api('POST', '/notes', { body: { title } }),
      await api('POST', '/notes', { body: { title }, token: alice.token }),
    ].map(({ body }) => body.doc)
    noteIds.push(...made.map(({ id }) => id))
    for (const { id } of made) {
      expect(id).toMatch(NOTE_ID_PATTERN)
    }
    expect(made[0].id).not.toBe(made[1].id)
  })

  it('a device may pick the id; one that is taken or no note id is refused, and the note there stays', async () => {
    const id = newNoteId()
    const create = (body: object) => api('POST', '/notes', { body })
    const first = await create({ id, title: `${RUN} first` })
    noteIds.push(id)
    expect(first.body.doc.id).toBe(id)
    expect((await create({ id, title: `${RUN} second` })).status).toBeGreaterThanOrEqual(400)
    expect((await stored(id)).title).toBe(`${RUN} first`)
    for (const bad of ['login', '12', 'a/b', `${id}x`]) {
      expect((await create({ id: bad })).status).toBe(400)
    }
  })

  it('an id never changes, not even by its owner', async () => {
    const note = await seedNote(`${RUN} fixed`, { owner: alice.user.id })
    const id = newNoteId()
    await api('PATCH', `/notes/${note.id}`, { body: { id, title: `${RUN} moved` }, token: alice.token })
    expect((await stored(note.id)).title).toBe(`${RUN} moved`)
    expect((await api('GET', `/notes/${id}`, { token: alice.token })).status).toBe(404)
  })

  it('a copy gets its own id', async () => {
    const note = await seedNote(`${RUN} original`)
    const copy = await payload.duplicate({ collection: 'notes', id: note.id, overrideAccess: true })
    noteIds.push(copy.id)
    expect(copy.id).toMatch(NOTE_ID_PATTERN)
    expect(copy.id).not.toBe(note.id)
  })

  it("a guest note's secret finds its id (GET /api/notes/by-secret), a wrong one nothing", async () => {
    const { doc } = (await api('POST', '/notes', { body: { title: `${RUN} by secret` } })).body
    noteIds.push(doc.id)
    const find = async (headers = {}) => (await api('GET', '/notes/by-secret', { headers })).body
    expect(await find({ [NOTE_SECRET_HEADER]: doc.secret })).toEqual({ id: doc.id })
    expect(await find({ [NOTE_SECRET_HEADER]: 'f'.repeat(40) })).toEqual({ id: null })
    expect(await find()).toEqual({ id: null })
  })
})

describe('Claiming guest notes (POST /api/notes/claim)', () => {
  const asGuest = (secret: string) => ({ [NOTE_SECRET_HEADER]: secret })

  const createGuestNote = async (title: string) => {
    const res = await api('POST', '/notes', { body: { title } })
    expect(res.status).toBe(201)
    noteIds.push(res.body.doc.id)
    return { id: res.body.doc.id as string, secret: res.body.doc.secret as string }
  }

  const claim = (notes: unknown, token?: string) =>
    api('POST', '/notes/claim', { body: { notes }, token })

  it('needs a login (401) and changes nothing without one', async () => {
    const note = await createGuestNote(`${RUN} claim no login`)
    const res = await claim([note], undefined)
    expect(res.status).toBe(401)
    expect((await stored(note.id)).secret).toBe(note.secret)
  })

  it('moves the notes to the user: owner set, secret cleared, old secret stops working', async () => {
    const one = await createGuestNote(`${RUN} claim one`)
    const two = await createGuestNote(`${RUN} claim two`)

    const res = await claim([one, two], alice.token)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ claimed: [one.id, two.id], failed: [] })

    for (const { id, secret } of [one, two]) {
      const note = await stored(id)
      expect(idOf(note.owner)).toBe(alice.user.id)
      expect(note.secret ?? null).toBeNull()
      // The old secret is now worthless
      expect(
        (
          await api('PATCH', `/notes/${id}`, {
            body: { title: '5' },
            headers: asGuest(secret),
          })
        ).status,
      ).toBe(403)
      expect((await api('DELETE', `/notes/${id}`, { headers: asGuest(secret) })).status).toBe(403)
    }

    // Like any new note of an account: Private, the owner edits it, others cannot
    expect((await api('GET', `/notes/${one.id}`)).status).toBe(404)
    expect(
      (await api('PATCH', `/notes/${one.id}`, { body: { title: '60' }, token: alice.token }))
        .status,
    ).toBe(200)
    expect(
      (await api('PATCH', `/notes/${one.id}`, { body: { title: '61' }, token: bob.token }))
        .status,
    ).toBe(403)
  })

  it('a shared guest note stays shared after the claim, at the same link', async () => {
    const note = await createGuestNote(`${RUN} claim shared`)
    await api('PATCH', `/notes/${note.id}`, {
      body: { visibility: 'link' },
      headers: asGuest(note.secret),
    })
    await claim([note], alice.token)
    expect((await api('GET', `/notes/${note.id}`)).status).toBe(200)
  })

  it('fails safely: wrong secret, already claimed, deleted note, a note that was never a guest note', async () => {
    const wrong = await createGuestNote(`${RUN} claim wrong`)
    const taken = await createGuestNote(`${RUN} claim taken`)
    const gone = await createGuestNote(`${RUN} claim gone`)
    const owned = await seedNote(`${RUN} claim owned`, { owner: alice.user.id })

    expect((await claim([taken], alice.token)).body.claimed).toEqual([taken.id])
    await payload.delete({ collection: 'notes', id: gone.id, overrideAccess: true })

    const res = await claim(
      [
        { id: wrong.id, secret: 'f'.repeat(40) },
        { id: wrong.id, secret: 123 },
        taken,
        gone,
        { id: owned.id, secret: 'a'.repeat(40) },
      ],
      bob.token,
    )
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ claimed: [], failed: [wrong.id, taken.id, gone.id, owned.id] })

    // Nothing changed hands
    expect((await stored(wrong.id)).secret).toBe(wrong.secret)
    expect((await stored(wrong.id)).owner ?? null).toBeNull()
    expect(idOf((await stored(taken.id)).owner)).toBe(alice.user.id)
    expect(idOf((await stored(owned.id)).owner)).toBe(alice.user.id)
  })

  it('claiming twice is safe: the second time fails and the owner stays', async () => {
    const note = await createGuestNote(`${RUN} claim twice`)
    expect((await claim([note], alice.token)).body).toEqual({ claimed: [note.id], failed: [] })
    expect((await claim([note], alice.token)).body).toEqual({ claimed: [], failed: [note.id] })
    expect((await claim([note], bob.token)).body).toEqual({ claimed: [], failed: [note.id] })
    expect(idOf((await stored(note.id)).owner)).toBe(alice.user.id)
  })

  it('a note the database could not save is in neither list, so the browser keeps it and tries again', async () => {
    const broken = await createGuestNote(`${RUN} claim broken`)
    const fine = await createGuestNote(`${RUN} claim fine`)
    const update = vi.spyOn(payload.db, 'updateOne').mockRejectedValueOnce(new Error('D1 is busy'))
    const res = await claim([broken, fine], alice.token)
    update.mockRestore()
    expect(res.body).toEqual({ claimed: [fine.id], failed: [] })
    expect((await stored(broken.id)).secret).toBe(broken.secret)

    expect((await claim([broken], alice.token)).body.claimed).toEqual([broken.id])
  })

  it('rejects a malformed body (400)', async () => {
    const note = await createGuestNote(`${RUN} claim malformed`)
    const tooMany = Array.from({ length: 51 }, () => note)
    for (const notes of [
      undefined,
      [],
      'x',
      [{ secret: note.secret }],
      [{ id: 'abc', secret: note.secret }],
      tooMany,
    ]) {
      expect((await claim(notes, alice.token)).status).toBe(400)
    }
    expect((await stored(note.id)).secret).toBe(note.secret)
  })
})

describe('Read and write sharing', () => {
  const text = (value: string) => [{ content: value, type: 'paragraph' }]
  const patch = (id: string, body: object, call: Call = {}, query = '') =>
    api('PATCH', `/notes/${id}${query}`, { ...call, body })

  it('shared notes are read-only until their owner allows writing', async () => {
    const note = await seedNote(`${RUN} read only`, { owner: alice.user.id, visibility: 'link' })
    expect(note.sharedAccess).toBe('read')
    expect((await patch(note.id, { content: text('no') })).status).toBe(403)
    expect((await patch(note.id, { sharedAccess: 'write' }, bob)).status).toBe(403)

    await patch(note.id, { sharedAccess: 'write' }, alice)
    expect((await patch(note.id, { content: text('guest') })).status).toBe(200)
    expect((await patch(note.id, { content: text('bob') }, bob)).status).toBe(200)
    expect((await stored(note.id)).content).toEqual(text('bob'))
    // Private again: closed, whatever `sharedAccess` still says
    await patch(note.id, { visibility: 'private' }, alice)
    expect((await stored(note.id)).sharedAccess).toBe('write')
    expect((await patch(note.id, { content: text('late') }, bob)).status).toBe(403)
  })

  it('someone who may write changes the text only, and cannot delete or list the note', async () => {
    const before = await seedNote(`${RUN} writable`, {
      owner: alice.user.id,
      sharedAccess: 'write',
      visibility: 'link',
    })
    const body = {
      owner: bob.user.id,
      revision: 99,
      sharedAccess: 'read',
      title: `${RUN} new title`,
      visibility: 'private',
    }
    for (const call of [{}, bob]) expect((await patch(before.id, body, call)).status).toBe(200)
    const after = await stored(before.id)
    expect(after).toMatchObject({
      revision: 0,
      sharedAccess: 'write',
      title: `${RUN} new title`,
      visibility: 'link',
    })
    expect(idOf(after.owner)).toBe(alice.user.id)
    expect((await api('DELETE', `/notes/${before.id}`, { token: bob.token })).status).toBe(403)

    // A bulk update names no note, so a link opens nothing there
    await api('PATCH', `/notes?where[id][equals]=${before.id}`, {
      body: { title: 'bulk' },
      token: bob.token,
    })
    expect((await stored(before.id)).title).toBe(`${RUN} new title`)
  })

  it('a guest shares their note for writing, and only the holder of its secret manages it', async () => {
    const { doc: note } = (await api('POST', '/notes', { body: { title: `${RUN} guest writable` } })).body
    noteIds.push(note.id)
    const headers = { [NOTE_SECRET_HEADER]: note.secret }
    const shared = { sharedAccess: 'write', visibility: 'link' }
    expect((await patch(note.id, shared, { headers })).body.doc).toMatchObject(shared)
    expect((await patch(note.id, { content: text('friend'), visibility: 'private' })).status).toBe(200)
    expect(await stored(note.id)).toMatchObject({ content: text('friend'), visibility: 'link' })
    await patch(note.id, { visibility: 'private' }, { headers })
    expect((await stored(note.id)).visibility).toBe('private')
  })

  it('a save that started from older text is refused, unless it says nothing about it', async () => {
    const note = await seedNote(`${RUN} two writers`, {
      owner: alice.user.id,
      sharedAccess: 'write',
      visibility: 'link',
    })
    const first = await patch(note.id, { content: text('alice') }, alice, '?revision=0')
    expect(first.body.doc.revision).toBe(1)
    expect((await patch(note.id, { content: text('bob') }, bob, '?revision=0')).status).toBe(409)
    expect((await stored(note.id)).content).toEqual(text('alice'))

    // The same text again (its answer got lost) and other settings are no conflict
    expect((await patch(note.id, { content: text('alice') }, alice, '?revision=0')).status).toBe(200)
    expect((await patch(note.id, { title: '7' }, alice)).body.doc.revision).toBe(1)
    expect((await patch(note.id, { content: text('bob') }, bob, '?revision=1')).status).toBe(200)
    expect((await patch(note.id, { content: text('keep mine') }, alice)).body.doc.revision).toBe(3)
  })

  /** Runs `change` after a save has read the note and before it writes. */
  const between = (change: () => Promise<unknown>) => {
    const updateOne = payload.db.updateOne
    vi.spyOn(payload.db, 'updateOne').mockImplementationOnce(async function (this: unknown, args) {
      await change()
      return updateOne.call(payload.db, args)
    })
  }
  const writable = (title: string) =>
    seedNote(`${RUN} ${title}`, { owner: alice.user.id, sharedAccess: 'write', visibility: 'link' })

  it('of saves sent at the same moment one is kept, and the others are told', async () => {
    const note = await writable('same moment')
    for (let revision = 0; revision < 5; revision++) {
      const saves = await Promise.all(
        [alice, bob, admin].map((who) =>
          patch(note.id, { content: text(`${who.user.id} ${revision}`) }, who, `?revision=${revision}`),
        ),
      )
      expect(saves.map(({ status }) => status).sort()).toEqual([200, 409, 409])
      const winner = saves.find(({ status }) => status === 200)!
      expect(winner.body.doc.revision).toBe(revision + 1)
      expect(await stored(note.id)).toMatchObject({
        content: winner.body.doc.content,
        revision: revision + 1,
      })
    }
  })

  it('a save that read the note before another one wrote it is refused', async () => {
    const note = await writable('in between')
    between(() => patch(note.id, { content: text('bob') }, bob, '?revision=0'))
    expect((await patch(note.id, { content: text('alice') }, alice, '?revision=0')).status).toBe(409)
    expect((await stored(note.id)).content).toEqual(text('bob'))
  })

  it('changing Share and the text at the same moment keeps both', async () => {
    const note = await writable('share meanwhile')
    between(() => patch(note.id, { content: text('bob') }, bob, '?revision=0'))
    expect((await patch(note.id, { sharedAccess: 'read' }, alice)).status).toBe(200)
    expect(await stored(note.id)).toMatchObject({
      content: text('bob'),
      revision: 1,
      sharedAccess: 'read',
    })

    between(() => patch(note.id, { visibility: 'private' }, alice))
    expect((await patch(note.id, { content: text('alice') }, alice, '?revision=1')).status).toBe(200)
    expect(await stored(note.id)).toMatchObject({ content: text('alice'), visibility: 'private' })
  })

  it('a writer whose last save was stored without an answer is no conflict', async () => {
    const note = await writable('lost answer')
    await patch(note.id, { content: text('one') }, alice, '?revision=0')
    const next = (sent: unknown) =>
      patch(note.id, { content: text('two') }, alice, `?revision=0&sent=${textHash(sent)}`)
    expect((await next(text('other'))).status).toBe(409)
    expect((await next(text('one'))).body.doc.revision).toBe(2)
  })
})
