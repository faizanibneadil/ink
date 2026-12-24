import { GRAPHQL_POST, REST_DELETE, REST_GET, REST_PATCH, REST_POST } from '@payloadcms/next/routes'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { NOTE_SECRET_HEADER, NOTE_SLUG_MAX_LENGTH } from '@/constants'
import config from '@/payload.config'
import type { Note, User } from '@/payload-types'
import { slugifyText } from '@/utilities/note-slug'
import { findPublicNotes } from '@/utilities/public-notes'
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
const seedNote = async (slug: string, data: Partial<Note> = {}) => {
  const note = await payload.create({
    collection: 'notes',
    data: { slug, ...data },
    overrideAccess: true,
  })
  noteIds.push(note.id)
  return note
}

const stored = (id: number) =>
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
      body: { slug: `${RUN} alice 1` },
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
      body: { owner: bob.user.id, slug: `${RUN} alice 2` },
      token: alice.token,
    })
    expect(byAlice.status).toBe(201)
    noteIds.push(byAlice.body.doc.id)
    expect(idOf(byAlice.body.doc.owner)).toBe(alice.user.id)

    const byAdmin = await api('POST', '/notes', {
      body: { owner: bob.user.id, slug: `${RUN} admin for bob` },
      token: admin.token,
    })
    expect(byAdmin.status).toBe(201)
    noteIds.push(byAdmin.body.doc.id)
    expect(idOf(byAdmin.body.doc.owner)).toBe(bob.user.id)
  })

  it('a user edits and deletes only their own notes; an admin edits all notes', async () => {
    const note = await seedNote(`${RUN} owned by alice`, { owner: alice.user.id })

    expect(
      (await api('PATCH', `/notes/${note.id}`, { body: { coverPosition: 10 }, token: bob.token }))
        .status,
    ).toBe(403)
    expect((await api('DELETE', `/notes/${note.id}`, { token: bob.token })).status).toBe(403)
    expect(
      (await api('PATCH', `/notes/${note.id}`, { body: { coverPosition: 20 }, token: alice.token }))
        .status,
    ).toBe(200)
    expect(
      (await api('PATCH', `/notes/${note.id}`, { body: { coverPosition: 30 }, token: admin.token }))
        .status,
    ).toBe(200)
    expect((await stored(note.id)).coverPosition).toBe(30)

    // The owner cannot hand the note to someone else
    await api('PATCH', `/notes/${note.id}`, { body: { owner: bob.user.id }, token: alice.token })
    expect(idOf((await stored(note.id)).owner)).toBe(alice.user.id)

    expect((await api('DELETE', `/notes/${note.id}`, { token: alice.token })).status).toBe(200)
  })

  it('a note with no owner: admins only', async () => {
    const note = await seedNote(`${RUN} no owner`)
    expect(note.owner ?? null).toBeNull()
    expect(
      (await api('PATCH', `/notes/${note.id}`, { body: { coverPosition: 10 }, token: alice.token }))
        .status,
    ).toBe(403)
    expect(
      (await api('PATCH', `/notes/${note.id}`, { body: { coverPosition: 10 }, token: admin.token }))
        .status,
    ).toBe(200)
  })

  it('a new note is Private: only its owner and admins read it', async () => {
    const created = await api('POST', '/notes', {
      body: { title: `${RUN} mine` },
      token: alice.token,
    })
    const { id, slug, visibility } = created.body.doc
    noteIds.push(id)
    expect(visibility).toBe('private')
    for (const [token, status] of [
      [undefined, 404],
      [bob.token, 404],
      [alice.token, 200],
      [admin.token, 200],
    ] as const) {
      expect((await api('GET', `/notes/${id}`, { token })).status).toBe(status)
      expect((await api('GET', `/notes/by-slug/${slug}`, { token })).status).toBe(status)
    }
  })

  it('Link: opens at its link, and is in no list and under no id; Public: everywhere', async () => {
    const note = await seedNote(`${RUN} shared`, { owner: alice.user.id })
    const share = (visibility: string, token?: string) =>
      api('PATCH', `/notes/${note.id}`, { body: { visibility }, token })
    /** What a stranger gets: by the link, by id, in a list, and through GraphQL. */
    const seen = async () => {
      const query = `{ Notes(where: { id: { equals: ${note.id} } }) { docs { id } } }`
      const link = await api('GET', `/notes/by-slug/${note.slug}`)
      expect(link.body?.secret).toBeUndefined()
      return [
        link.status,
        (await api('GET', `/notes/${note.id}`)).status,
        (await api('GET', `/notes?where[id][equals]=${note.id}`)).body.totalDocs,
        (await graphql(query)).data.Notes.docs.length,
      ]
    }
    expect((await share('public')).status).toBe(403)
    expect((await share('public', bob.token)).status).toBe(403)
    expect(await seen()).toEqual([404, 404, 0, 0])

    expect((await share('link', alice.token)).status).toBe(200)
    expect(await seen()).toEqual([200, 404, 0, 0])

    // Shared: a new title keeps the address people have
    const renamed = await api('PATCH', `/notes/${note.id}`, {
      body: { title: `${RUN} other title` },
      token: alice.token,
    })
    expect(renamed.body.doc.slug).toBe(note.slug)

    await share('public', alice.token)
    expect(await seen()).toEqual([200, 200, 1, 1])
    await share('private', alice.token)
    expect(await seen()).toEqual([404, 404, 0, 0])
  })

  it('deleting a user keeps their notes, with no owner', async () => {
    const carol = await createUser('carol', 'user')
    const note = await seedNote(`${RUN} owned by carol`, { owner: carol.user.id })
    await payload.delete({ collection: 'users', id: carol.user.id, overrideAccess: true })
    expect((await stored(note.id)).owner ?? null).toBeNull()
  })
})

describe('Searching Public notes (/search)', () => {
  it('finds only Public notes, by every word of the title, whatever the length of a word', async () => {
    const seed = (title: string, visibility: Note['visibility']) =>
      seedNote(`${RUN} ${title}`, { owner: alice.user.id, title: `${RUN} ${title}`, visibility })
    const trip = await seed('Lahore trip plan', 'public')
    await seed('Lahore trip plan link', 'link')
    await seed('Lahore trip plan private', 'private')
    const found = async (query: string) =>
      (await findPublicNotes(`${RUN} ${query}`, 1)).notes.map(({ id }) => id)
    expect(await found('lahore TRIP')).toEqual([trip.id])
    expect(await found('lahore tax')).toEqual([])
    expect(await found('ل'.repeat(80))).toEqual([])
    expect((await findPublicNotes(RUN, 1)).total).toBe(1)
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
      id: res.body.doc.id as number,
      secret: res.body.doc.secret as string,
      doc: res.body.doc,
    }
  }

  it('a visitor who is not logged in creates a note and gets its secret once', async () => {
    const { doc, id, secret } = await createGuestNote({ slug: `${RUN} guest 1` })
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
      slug: `${RUN} guest sets`,
    })
    expect(doc.owner ?? null).toBeNull()
    expect(secret).not.toBe(WRONG)
    expect(await stored(id)).toMatchObject({ secret, visibility: 'private' })
  })

  it('a guest shares their note without logging in; a stranger cannot, and never gets the secret', async () => {
    const { doc, id, secret } = await createGuestNote({ title: `${RUN} guest shares` })
    const share = (visibility: string, headers = {}) =>
      api('PATCH', `/notes/${id}`, { body: { visibility }, headers })
    /** What a stranger gets: by the link, and by id. */
    const seen = async () => {
      const link = await api('GET', `/notes/by-slug/${doc.slug}`)
      expect(link.body.secret).toBeUndefined()
      return [link.status, (await api('GET', `/notes/${id}`)).status]
    }
    expect((await share('public')).status).toBe(403)
    expect((await share('public', asGuest(WRONG))).status).toBe(403)
    expect(await seen()).toEqual([404, 404])

    expect((await share('link', asGuest(secret))).status).toBe(200)
    expect(await seen()).toEqual([200, 404])
    // Shared is for reading only
    expect((await api('PATCH', `/notes/${id}`, { body: { title: 'x' } })).status).toBe(403)

    expect((await share('public', asGuest(secret))).status).toBe(200)
    expect(await seen()).toEqual([200, 200])
    expect((await findPublicNotes(`${RUN} guest shares`, 1)).total).toBe(1)

    await share('private', asGuest(secret))
    expect(await seen()).toEqual([404, 404])
  })

  it('with the secret header the guest reads, changes and deletes the note', async () => {
    const { id, secret } = await createGuestNote({ slug: `${RUN} guest crud` })

    const read = await api('GET', `/notes/${id}`, { headers: asGuest(secret) })
    expect(read.status).toBe(200)
    expect(read.body.secret).toBeUndefined()

    const changed = await api('PATCH', `/notes/${id}`, {
      body: { coverPosition: 15 },
      headers: asGuest(secret),
    })
    expect(changed.status).toBe(200)
    expect(changed.body.doc.coverPosition).toBe(15)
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
    const { id, secret } = await createGuestNote({ slug: `${RUN} guest private` })
    const missing = 2 ** 31 - 1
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
          (await api('PATCH', `/notes/${target}`, { body: { coverPosition: 1 }, headers })).status,
        ).toBe(403)
        expect((await api('DELETE', `/notes/${target}`, { headers })).status).toBe(403)
      }
    }
    // Logged in is not enough either
    expect((await api('GET', `/notes/${id}`, { token: alice.token })).status).toBe(404)
    expect(
      (await api('PATCH', `/notes/${id}`, { body: { coverPosition: 1 }, token: alice.token }))
        .status,
    ).toBe(403)
    expect((await stored(id)).coverPosition).not.toBe(1)
  })

  it('the secret is not accepted as a ?secret= query parameter (it would end up in Workers Logs)', async () => {
    const { id, secret } = await createGuestNote({ slug: `${RUN} guest query` })
    expect((await api('GET', `/notes/${id}?secret=${secret}`)).status).toBe(404)
  })

  it('guest notes are not listed, except to admins and to the holder of the secret', async () => {
    const { id, secret } = await createGuestNote({ slug: `${RUN} guest listed` })
    const publicNote = await seedNote(`${RUN} listed public`, { visibility: 'public' })
    const where = `where[id][in]=${id},${publicNote.id}`
    const ids = async (call: Call) =>
      ((await api('GET', `/notes?${where}`, call)).body.docs as Note[]).map((d) => d.id).sort()

    expect(await ids({})).toEqual([publicNote.id])
    expect(await ids({ token: alice.token })).toEqual([publicNote.id])
    expect(await ids({ headers: asGuest(WRONG) })).toEqual([publicNote.id])
    expect(await ids({ headers: asGuest(secret) })).toEqual([id, publicNote.id].sort())
    expect(await ids({ token: admin.token })).toEqual([id, publicNote.id].sort())
  })

  it('nobody can query or read the secret field, admins included', async () => {
    const { secret } = await createGuestNote({ slug: `${RUN} guest probe` })
    for (const call of [{}, { token: admin.token }] as Call[]) {
      const res = await api('GET', `/notes?where[secret][equals]=${secret}`, call)
      expect(res.status).toBe(400)
      const prefix = await api('GET', `/notes?where[secret][like]=${secret.slice(0, 4)}`, call)
      expect(prefix.status).toBe(400)
    }
    const list = await api('GET', '/notes?limit=100', { token: admin.token })
    expect(list.status).toBe(200)
    expect((list.body.docs as Note[]).every((doc) => doc.secret === undefined)).toBe(true)
  })

  it('GraphQL: guest notes stay private and the secret is never returned', async () => {
    const { id, secret } = await createGuestNote({ slug: `${RUN} guest graphql` })
    const query = `{ Notes(where: { id: { equals: ${id} } }) { docs { id secret } } }`
    expect((await graphql(query)).data.Notes.docs).toEqual([])
    expect((await graphql(query, asGuest(secret))).data.Notes.docs).toEqual([{ id, secret: null }])
  })

  it("a logged-in user who holds a guest note's secret can change it", async () => {
    const { id, secret } = await createGuestNote({ slug: `${RUN} guest then login` })
    const res = await api('PATCH', `/notes/${id}`, {
      body: { coverPosition: 70 },
      headers: asGuest(secret),
      token: bob.token,
    })
    expect(res.status).toBe(200)
    expect((await stored(id)).owner ?? null).toBeNull()
  })

  it('guest notes with no slug still save, each with its own slug', async () => {
    const a = await createGuestNote()
    const b = await createGuestNote({ slug: '!!!' })
    const [slugA, slugB] = [(await stored(a.id)).slug, (await stored(b.id)).slug]
    // No title and no usable slug: `note`, `note-2`, ... (src/collections/notes.ts, noteSlug)
    expect(slugA).toMatch(/^note(-[0-9a-z]+)?$/)
    expect(slugB).toMatch(/^note(-[0-9a-z]+)?$/)
    expect(slugA).not.toBe(slugB)
    // A logged-in user's note with no slug skips the guest notes' fallbacks too
    const byAlice = await api('POST', '/notes', { body: {}, token: alice.token })
    expect(byAlice.status).toBe(201)
    noteIds.push(byAlice.body.doc.id)
    expect([slugA, slugB]).not.toContain(byAlice.body.doc.slug)
  })

  it('notes created by server code with no user are ordinary notes, not guest notes', async () => {
    const note = await seedNote(`${RUN} server note`)
    expect((await stored(note.id)).secret ?? null).toBeNull()
  })
})

describe('Note slugs from titles', () => {
  it('a note is created with a slug made from its title, unique across every note', async () => {
    const title = `${RUN} Shopping list`
    const first = await api('POST', '/notes', { body: { title } })
    const second = await api('POST', '/notes', { body: { title } })
    const third = await api('POST', '/notes', { body: { title }, token: alice.token })
    noteIds.push(first.body.doc.id, second.body.doc.id, third.body.doc.id)
    const base = slugifyText(title)
    expect(first.body.doc.slug).toBe(base)
    // A guest cannot read the first guest's note, yet never gets its slug
    expect(second.body.doc.slug).toBe(`${base}-2`)
    expect(third.body.doc.slug).toBe(`${base}-3`)
  })

  it('the slug follows the title, and stays when the title does not change', async () => {
    const created = await api('POST', '/notes', { body: { title: `${RUN} Draft` } })
    const { id, secret } = created.body.doc
    noteIds.push(id)
    const headers = { [NOTE_SECRET_HEADER]: secret }
    const renamed = await api('PATCH', `/notes/${id}`, {
      body: { title: `${RUN} Trip to Lahore` },
      headers,
    })
    expect(renamed.status).toBe(200)
    expect(renamed.body.doc.slug).toBe(slugifyText(`${RUN} Trip to Lahore`))
    const same = await api('PATCH', `/notes/${id}`, {
      body: { content: [], title: `${RUN} Trip to Lahore` },
      headers,
    })
    expect(same.body.doc.slug).toBe(renamed.body.doc.slug)
  })

  it('a long title gives a slug within the limit; a reserved path is never a slug', async () => {
    const long = await api('POST', '/notes', { body: { title: `${RUN} ${'word '.repeat(30)}` } })
    const login = await api('POST', '/notes', { body: { title: 'Login' } })
    noteIds.push(long.body.doc.id, login.body.doc.id)
    expect(long.body.doc.slug.length).toBeLessThanOrEqual(NOTE_SLUG_MAX_LENGTH)
    expect(login.body.doc.slug).not.toBe('login')
    expect(login.body.doc.slug).toMatch(/^login-/)
  })

  it('a slug typed by hand wins over the title', async () => {
    const res = await api('POST', '/notes', {
      body: { slug: `${RUN} by hand`, title: `${RUN} Something else` },
      token: alice.token,
    })
    noteIds.push(res.body.doc.id)
    expect(res.body.doc.slug).toBe(slugifyText(`${RUN} by hand`))
  })
})

describe('Claiming guest notes (POST /api/notes/claim)', () => {
  const asGuest = (secret: string) => ({ [NOTE_SECRET_HEADER]: secret })

  const createGuestNote = async (slug: string) => {
    const res = await api('POST', '/notes', { body: { slug } })
    expect(res.status).toBe(201)
    noteIds.push(res.body.doc.id)
    return { id: res.body.doc.id as number, secret: res.body.doc.secret as string }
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
            body: { coverPosition: 5 },
            headers: asGuest(secret),
          })
        ).status,
      ).toBe(403)
      expect((await api('DELETE', `/notes/${id}`, { headers: asGuest(secret) })).status).toBe(403)
    }

    // Like any new note of an account: Private, the owner edits it, others cannot
    expect((await api('GET', `/notes/${one.id}`)).status).toBe(404)
    expect(
      (await api('PATCH', `/notes/${one.id}`, { body: { coverPosition: 60 }, token: alice.token }))
        .status,
    ).toBe(200)
    expect(
      (await api('PATCH', `/notes/${one.id}`, { body: { coverPosition: 61 }, token: bob.token }))
        .status,
    ).toBe(403)
  })

  it('a shared guest note stays shared after the claim, at the same link', async () => {
    const note = await createGuestNote(`${RUN} claim shared`)
    const shared = await api('PATCH', `/notes/${note.id}`, {
      body: { visibility: 'link' },
      headers: asGuest(note.secret),
    })
    await claim([note], alice.token)
    expect((await api('GET', `/notes/by-slug/${shared.body.doc.slug}`)).status).toBe(200)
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
        { id: wrong.id + 0, secret: 123 },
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
