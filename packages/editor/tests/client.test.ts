import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createInkClient } from '../src/client'
import { INK_URL, NOTE_SECRET_HEADER, OLD_GUEST_NOTES_STORAGE_KEY } from '../src/constants'
import { addGuestNote, getGuestNote, listGuestNotes } from '../src/guest-notes'
import { keepUnsavedNote, listUnsavedNotes } from '../src/unsaved-notes'
import { noteTitleFrom } from '../src/note-title'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status })

describe('createInkClient', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('sends notes to Ink itself by default', async () => {
    fetchMock.mockResolvedValue(
      json({ doc: { createdAt: 'now', id: 'one', title: 'Hello' } }),
    )
    await createInkClient().createNote('Hello')
    expect(String(fetchMock.mock.calls[0]![0])).toBe(`${INK_URL}/api/notes?depth=0`)
  })

  it('keeps a guest note and its secret, and sends the secret only in a header', async () => {
    const client = createInkClient({ baseUrl: 'https://ink.test/' })
    fetchMock.mockResolvedValueOnce(
      json({ doc: { createdAt: 'now', id: 'seven', secret: 's3cret', title: 'Theory' } }),
    )
    expect(await client.createNote('Theory')).toEqual({ id: 'seven' })
    expect(getGuestNote('seven')).toMatchObject({ secret: 's3cret' })

    fetchMock.mockResolvedValueOnce(json({ doc: {} }))
    await client.saveNote('seven', { content: [], title: 'Theory 2' })
    const [url, init] = fetchMock.mock.calls[1]!
    expect(String(url)).toBe('https://ink.test/api/notes/seven?depth=0')
    expect(String(url)).not.toContain('s3cret')
    expect(new Headers(init!.headers).get(NOTE_SECRET_HEADER)).toBe('s3cret')
  })

  it("brings a guest note's stored title up to date when it loads", async () => {
    const client = createInkClient({ baseUrl: '' })
    fetchMock.mockResolvedValueOnce(
      json({ doc: { createdAt: 'now', id: 'seven', secret: 's3cret', title: 'Theory' } }),
    )
    await client.createNote('Theory')
    fetchMock.mockResolvedValueOnce(json({ id: 'seven', owner: null, title: 'Proof' }))
    await client.getNote('seven')
    expect(listGuestNotes()).toEqual([
      expect.objectContaining({ id: 'seven', secret: 's3cret', title: 'Proof' }),
    ])
  })

  it('moves guest notes stored under a number to their new id, and keeps the ones it cannot ask for', async () => {
    const old = ['a', 'gone', 'b'].map((secret, id) => ({ createdAt: 'then', id, secret, slug: 's', title: secret }))
    localStorage.setItem(OLD_GUEST_NOTES_STORAGE_KEY, JSON.stringify(old))
    const kept = () => JSON.parse(localStorage.getItem(OLD_GUEST_NOTES_STORAGE_KEY) ?? '[]') as typeof old
    const client = createInkClient({ baseUrl: '' })

    fetchMock.mockResolvedValueOnce(json({ id: 'newA' }))
    fetchMock.mockResolvedValueOnce(json({ id: null }))
    fetchMock.mockResolvedValueOnce(json({}, 500))
    await client.upgradeGuestNotes()
    expect(new Headers(fetchMock.mock.calls[0]![1]!.headers).get(NOTE_SECRET_HEADER)).toBe('a')
    expect(listGuestNotes()).toEqual([{ createdAt: 'then', id: 'newA', secret: 'a', title: 'a' }])
    expect(kept().map(({ secret }) => secret)).toEqual(['b'])

    fetchMock.mockResolvedValueOnce(json({ id: 'newB' }))
    await client.upgradeGuestNotes()
    expect(listGuestNotes().map(({ id }) => id)).toEqual(['newA', 'newB'])
    expect(kept()).toEqual([])
  })

  it('deleting forgets a guest note once the server has not got it, and keeps it on any other answer', async () => {
    const client = createInkClient({ baseUrl: '' })
    const add = () => addGuestNote({ createdAt: 'now', id: 'seven', secret: 's3cret', title: 'x' })
    add()
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    await expect(client.deleteNote('seven')).rejects.toMatchObject({ status: 0 })
    fetchMock.mockResolvedValueOnce(json({}, 500))
    await expect(client.deleteNote('seven')).rejects.toMatchObject({ status: 500 })
    expect(getGuestNote('seven')).toBeDefined()

    fetchMock.mockResolvedValueOnce(json({}))
    await client.deleteNote('seven')
    const [url, init] = fetchMock.mock.lastCall!
    expect([url, init!.method]).toEqual(['/api/notes/seven?depth=0', 'DELETE'])
    expect(new Headers(init!.headers).get(NOTE_SECRET_HEADER)).toBe('s3cret')
    expect(getGuestNote('seven')).toBeUndefined()

    add()
    fetchMock.mockResolvedValueOnce(json({}, 403))
    await client.deleteNote('seven')
    expect(getGuestNote('seven')).toBeUndefined()

    // An account's note: the login may have expired, so it is not taken as deleted
    fetchMock.mockResolvedValueOnce(json({}, 403))
    await expect(client.deleteNote('mine')).rejects.toMatchObject({ status: 403 })
  })

  it('claiming forgets only the notes the server answered for', async () => {
    const ids = ['mine', 'gone', 'busy']
    const stored = () => listGuestNotes().map(({ id }) => id)
    for (const id of ids) addGuestNote({ createdAt: 'now', id, secret: id, title: id })
    const client = createInkClient({ baseUrl: '' })

    fetchMock.mockResolvedValueOnce(json({}, 500))
    await client.claimGuestNotes()
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    await expect(client.claimGuestNotes()).rejects.toMatchObject({ status: 0 })
    expect(stored()).toEqual(ids)

    fetchMock.mockResolvedValueOnce(json({ claimed: ['mine'], failed: ['gone'] }))
    await client.claimGuestNotes()
    expect(stored()).toEqual(['busy'])
  })

  it('a note made after a login had ended is claimed by that user only', async () => {
    const client = createInkClient({ baseUrl: '' })
    fetchMock.mockResolvedValueOnce(json({ doc: { createdAt: 'now', id: 'one', secret: 's' } }))
    await client.createNote('Mine', { userId: 7 })
    fetchMock.mockClear()
    await client.claimGuestNotes(8)
    await client.claimGuestNotes()
    expect(fetchMock).not.toHaveBeenCalled()
    fetchMock.mockResolvedValueOnce(json({ claimed: ['one'] }))
    await client.claimGuestNotes(7)
    expect(listGuestNotes()).toEqual([])
  })

  it('saves kept text for its own user only, never over a newer version', async () => {
    const client = createInkClient({ baseUrl: '' })
    const content = [{ content: [{ text: 'Kept', type: 'text' }], type: 'heading' }]
    const ids = ['same', 'changed', 'gone', 'offline']
    for (const id of ids) keepUnsavedNote({ content, id, revision: 3, userId: 7 })
    await client.syncUnsavedNotes(8)
    await client.syncUnsavedNotes(77)
    expect(fetchMock).not.toHaveBeenCalled()

    fetchMock.mockImplementation(async (url, init) => {
      if (init?.method === 'POST') return json({ doc: { createdAt: 'now', id: 'new' } })
      expect(String(url)).toContain('revision=3')
      if (String(url).includes('offline')) throw new TypeError('offline')
      const status = String(url).includes('changed') ? 409 : String(url).includes('gone') ? 403 : 200
      return json({ doc: { revision: 4 } }, status)
    })
    await client.syncUnsavedNotes(7)
    expect(listUnsavedNotes(7).map(({ id }) => id).sort()).toEqual(['changed', 'offline'])
    const posts = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')
    expect(posts.map(([, init]) => JSON.parse(String(init!.body)))).toEqual([{ content, title: 'Kept' }])
  })

  it('sends its own headers (an API key) with every request', async () => {
    const client = createInkClient({ baseUrl: '', headers: { Authorization: 'users API-Key k' } })
    fetchMock.mockResolvedValue(
      json({ doc: { createdAt: 'now', id: 'two', title: 'Mine' } }),
    )
    await client.createNote('Mine')
    const [url, init] = fetchMock.mock.calls[0]!
    expect(String(url)).toBe('/api/notes?depth=0')
    expect(new Headers(init!.headers).get('Authorization')).toBe('users API-Key k')
    // An account's note (no secret in the answer) is not kept as a guest note
    expect(listGuestNotes()).toEqual([])
  })

  it('reads a missing or forbidden note as null and throws on other errors', async () => {
    const client = createInkClient()
    fetchMock.mockResolvedValueOnce(json({}, 404))
    expect(await client.getNote('one')).toBeNull()
    fetchMock.mockResolvedValueOnce(json({ errors: [{ message: 'Boom' }] }, 500))
    await expect(client.getNote('one')).rejects.toMatchObject({ message: 'Boom', status: 500 })
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    await expect(client.getNote('one')).rejects.toMatchObject({ status: 0 })
  })
})

describe('noteLinks', () => {
  const fetchMock = vi.fn<typeof fetch>()
  const sent = (call: number) => new URL(String(fetchMock.mock.calls[call]![0]), 'https://ink.test')

  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('fetch', fetchMock)
  })
  afterEach(() => {
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it("asks for one page of the user's own notes, without the open one, with every word searched for", async () => {
    const { findNotes } = createInkClient({ baseUrl: '' }).noteLinks({ noteId: 'open', userId: 7 })
    fetchMock.mockResolvedValueOnce(
      json({ docs: [{ id: 'one', title: 'Two sum' }, { id: 'two', title: null }], hasNextPage: true }),
    )
    expect(await findNotes!(` sum  two${'é'.repeat(30)}`, 2)).toEqual({
      hasMore: true,
      notes: [{ id: 'one', title: 'Two sum' }, { id: 'two', title: 'Untitled' }],
    })
    const params = sent(0).searchParams
    expect(params.get('page')).toBe('2')
    expect(params.get('limit')).toBe('30')
    expect(params.get('where[and][0][owner][equals]')).toBe('7')
    expect(params.get('where[and][1][id][not_equals]')).toBe('open')
    expect(params.get('where[and][2][title][contains]')).toBe('sum')
    // Cut to 48 bytes, between letters: D1 refuses longer patterns
    expect(params.get('where[and][3][title][contains]')).toBe(`two${'é'.repeat(22)}`)
  })

  it("lists a guest's notes from this browser, without a request", async () => {
    const guestNote = { secret: 's' }
    addGuestNote({ ...guestNote, createdAt: '2026-01-01', id: 'old', title: 'Graph theory' })
    addGuestNote({ ...guestNote, createdAt: '2026-01-02', id: 'new', title: 'Theory of graphs' })
    addGuestNote({ ...guestNote, createdAt: '2026-01-03', id: 'open', title: 'Graph theory too' })
    const { findNotes, getTitles } = createInkClient({ baseUrl: '' }).noteLinks({
      noteId: 'open',
      userId: null,
    })
    expect((await findNotes!('THEORY graph', 1)).notes).toEqual([
      { id: 'new', title: 'Theory of graphs' },
      { id: 'old', title: 'Graph theory' },
    ])
    expect((await findNotes!('trees', 1)).notes).toEqual([])
    expect(await getTitles!(['old', 'gone'])).toEqual([
      { id: 'old', title: 'Graph theory' },
    ])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('asks for titles at most 50 notes at a time', async () => {
    const { getTitles } = createInkClient({ baseUrl: '' }).noteLinks({ userId: 7 })
    fetchMock.mockImplementation(async () => json({ docs: [{ id: 'one', title: 'One' }] }))
    expect(await getTitles!(Array.from({ length: 51 }, (_, n) => `n${n}`))).toHaveLength(2)
    expect(sent(0).searchParams.get('where[id][in]')!.split(',')).toHaveLength(50)
    expect(sent(1).searchParams.get('where[id][in]')).toBe('n50')
  })

  it('asks for the titles of well-formed ids only', async () => {
    const { getTitles } = createInkClient({ baseUrl: '' }).noteLinks({ userId: 7 })
    const broken = ['', 'javascript:alert(1)', "it's (x)", 'a,b', null, 5, ['one']] as string[]
    expect(await getTitles!(broken)).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
    fetchMock.mockResolvedValueOnce(json({ docs: [{ id: 'one', title: 'One' }] }))
    expect(await getTitles!([...broken, 'one'])).toEqual([{ id: 'one', title: 'One' }])
    expect(sent(0).searchParams.get('where[id][in]')).toBe('one')
  })

  it("opens notes on Ink, also when requests go through the site's own backend", () => {
    const url = (baseUrl?: string) => createInkClient({ baseUrl }).noteLinks().noteUrl('a/b')
    expect(url('')).toBe('/a%2Fb')
    expect(url('https://ink.test/')).toBe('https://ink.test/a%2Fb')
    expect(url('/api/ink')).toBe(`${INK_URL}/a%2Fb`)
    expect(url()).toBe(`${INK_URL}/a%2Fb`)
  })
})

describe('noteTitleFrom', () => {
  it("is the first block's text, or Untitled", () => {
    expect(noteTitleFrom([{ content: [{ text: '  Two  sum ', type: 'text' }] }])).toBe('Two sum')
    expect(
      noteTitleFrom([
        {
          content: [
            { text: 'After ', type: 'text' },
            { props: { noteId: 'aB3dE5gH7jK', title: 'Graphs' }, type: 'noteLink' },
          ],
        },
      ]),
    ).toBe('After Graphs')
    expect(noteTitleFrom([{ content: [{ props: { title: {} }, type: 'noteLink' }] }])).toBe('Untitled')
    expect(noteTitleFrom([{ type: 'table' }])).toBe('Untitled')
    expect(noteTitleFrom([])).toBe('Untitled')
  })
})
