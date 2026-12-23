import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createInkClient } from '../src/client'
import { INK_URL, NOTE_SECRET_HEADER } from '../src/constants'
import { getGuestNote, listGuestNotes } from '../src/guest-notes'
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
      json({ doc: { createdAt: 'now', id: 1, slug: 'hello', title: 'Hello' } }),
    )
    await createInkClient().createNote('Hello')
    expect(String(fetchMock.mock.calls[0]![0])).toBe(`${INK_URL}/api/notes?depth=0`)
  })

  it('keeps a guest note and its secret, and sends the secret only in a header', async () => {
    const client = createInkClient({ baseUrl: 'https://ink.test/' })
    fetchMock.mockResolvedValueOnce(
      json({ doc: { createdAt: 'now', id: 7, secret: 's3cret', slug: 'theory', title: 'Theory' } }),
    )
    expect(await client.createNote('Theory')).toEqual({ id: 7, slug: 'theory' })
    expect(getGuestNote(7)).toMatchObject({ secret: 's3cret', slug: 'theory' })

    fetchMock.mockResolvedValueOnce(json({ doc: { slug: 'theory-2' } }))
    expect(await client.saveNote(7, { content: [], title: 'Theory 2' })).toBe('theory-2')
    const [url, init] = fetchMock.mock.calls[1]!
    expect(String(url)).toBe('https://ink.test/api/notes/7?depth=0')
    expect(String(url)).not.toContain('s3cret')
    expect(new Headers(init!.headers).get(NOTE_SECRET_HEADER)).toBe('s3cret')
  })

  it("brings a guest note's stored slug and title up to date when it loads", async () => {
    const client = createInkClient({ baseUrl: '' })
    fetchMock.mockResolvedValueOnce(
      json({ doc: { createdAt: 'now', id: 7, secret: 's3cret', slug: 'theory', title: 'Theory' } }),
    )
    await client.createNote('Theory')
    fetchMock.mockResolvedValueOnce(json({ id: 7, owner: null, slug: 'proof', title: 'Proof' }))
    await client.getNote(7)
    expect(listGuestNotes()).toEqual([
      expect.objectContaining({ id: 7, secret: 's3cret', slug: 'proof', title: 'Proof' }),
    ])
  })

  it('sends its own headers (an API key) with every request', async () => {
    const client = createInkClient({ baseUrl: '', headers: { Authorization: 'users API-Key k' } })
    fetchMock.mockResolvedValue(
      json({ doc: { createdAt: 'now', id: 2, slug: 'mine', title: 'Mine' } }),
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
    expect(await client.getNote(1)).toBeNull()
    fetchMock.mockResolvedValueOnce(json({ errors: [{ message: 'Boom' }] }, 500))
    await expect(client.getNote(1)).rejects.toMatchObject({ message: 'Boom', status: 500 })
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    await expect(client.getNote(1)).rejects.toMatchObject({ status: 0 })
  })
})

describe('noteTitleFrom', () => {
  it("is the first block's text, or Untitled", () => {
    expect(noteTitleFrom([{ content: [{ text: '  Two  sum ', type: 'text' }] }])).toBe('Two sum')
    expect(noteTitleFrom([{ type: 'table' }])).toBe('Untitled')
    expect(noteTitleFrom([])).toBe('Untitled')
  })
})
