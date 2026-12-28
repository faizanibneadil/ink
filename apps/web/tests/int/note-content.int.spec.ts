import { REST_DELETE, REST_GET, REST_PATCH, REST_POST } from '@payloadcms/next/routes'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { NOTE_CONTENT_MAX_BYTES, NOTE_SECRET_HEADER } from '@/constants'
import config from '@/payload.config'
import type { User } from '@/payload-types'

/*
 * A note's `title` and `content` (src/collections/notes.ts) through Payload's real REST route handler, as the
 * website's note page saves them: guests with the note's secret, users with their login.
 */

const ORIGIN = 'http://localhost:3000'
const RUN = `note-content-int-${Date.now()}`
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
  for (const id of noteIds) {
    await payload.delete({ collection: 'notes', id, overrideAccess: true }).catch(() => {})
  }
  for (const id of userIds) {
    await payload.delete({ collection: 'users', id, overrideAccess: true }).catch(() => {})
  }
})

/** A small BlockNote document: a heading and a code block. */
const CONTENT = [
  {
    id: 'a',
    type: 'heading',
    props: { level: 1 },
    content: [{ type: 'text', text: 'Hello', styles: {} }],
    children: [],
  },
  {
    id: 'b',
    type: 'codeBlock',
    props: { language: 'typescript' },
    content: [{ type: 'text', text: 'const a = 1', styles: {} }],
    children: [],
  },
]

/** Creates a guest note over REST, as the website does for a visitor who is not logged in. */
const createGuestNote = async () => {
  const res = await api('POST', '/notes', { body: { title: 'Untitled' } })
  expect(res.status).toBe(201)
  noteIds.push(res.body.doc.id)
  return { id: res.body.doc.id as number, secret: res.body.doc.secret as string }
}

describe('Note title and content', () => {
  it('the title follows the first block when only the text is saved, and stays when only something else is', async () => {
    const { id } = await createGuestNote()
    const save = async (body: Record<string, unknown>) =>
      (await api('PATCH', `/notes/${id}`, { body, token: admin.token })).body.doc.title

    expect(await save({ content: CONTENT })).toBe('Hello')
    expect(await save({ title: 'By hand' })).toBe('By hand')
    expect(await save({ content: CONTENT, visibility: 'link' })).toBe('By hand')
    expect(await save({ content: null })).toBe('Untitled')
  })

  it('a guest saves content and title with the secret and reads them back', async () => {
    const { id, secret } = await createGuestNote()
    const headers = { [NOTE_SECRET_HEADER]: secret }

    const saved = await api('PATCH', `/notes/${id}`, {
      body: { content: CONTENT, title: 'Hello' },
      headers,
    })
    expect(saved.status).toBe(200)

    const read = await api('GET', `/notes/${id}`, { headers })
    expect(read.status).toBe(200)
    expect(read.body.title).toBe('Hello')
    expect(read.body.content).toEqual(CONTENT)
    expect(read.body.secret).toBeUndefined()
  })

  it('without the secret nothing is saved', async () => {
    const { id } = await createGuestNote()
    const res = await api('PATCH', `/notes/${id}`, { body: { content: CONTENT, title: 'Stolen' } })
    expect(res.status).toBe(403)
    const note = await payload.findByID({ collection: 'notes', depth: 0, id, overrideAccess: true })
    expect(note.title).toBe('Untitled')
    expect(note.content ?? null).toBeNull()
  })

  it('an owner saves; another user cannot; an admin can', async () => {
    const created = await api('POST', '/notes', { body: { title: 'Untitled' }, token: alice.token })
    expect(created.status).toBe(201)
    const id = created.body.doc.id as number
    noteIds.push(id)

    expect(
      (
        await api('PATCH', `/notes/${id}`, {
          body: { content: CONTENT, title: 'Hello' },
          token: alice.token,
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await api('PATCH', `/notes/${id}`, {
          body: { content: [], title: 'Bob' },
          token: bob.token,
        })
      ).status,
    ).toBe(403)
    expect(
      (await api('PATCH', `/notes/${id}`, { body: { title: 'By admin' }, token: admin.token }))
        .status,
    ).toBe(200)

    const read = await api('GET', `/notes/${id}`, { token: alice.token })
    expect(read.body.title).toBe('By admin')
    expect(read.body.content).toEqual(CONTENT)
  })

  it('refuses content over the limit, or content that is not a list of blocks, with 400', async () => {
    const { id, secret } = await createGuestNote()
    const headers = { [NOTE_SECRET_HEADER]: secret }
    const big = [{ type: 'paragraph', content: 'x'.repeat(NOTE_CONTENT_MAX_BYTES) }]

    const tooLarge = await api('PATCH', `/notes/${id}`, { body: { content: big }, headers })
    expect(tooLarge.status).toBe(400)
    expect(JSON.stringify(tooLarge.body)).toContain('too large')

    const notAList = await api('PATCH', `/notes/${id}`, {
      body: { content: { type: 'paragraph' } },
      headers,
    })
    expect(notAList.status).toBe(400)
  })

  it('refuses a title over 200 characters', async () => {
    const { id, secret } = await createGuestNote()
    const res = await api('PATCH', `/notes/${id}`, {
      body: { title: 'x'.repeat(201) },
      headers: { [NOTE_SECRET_HEADER]: secret },
    })
    expect(res.status).toBe(400)
  })
})
