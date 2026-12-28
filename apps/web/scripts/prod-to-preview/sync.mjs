// Copies the notes of the production database into the preview database (Ink v2), from Lexical to BlockNote.
//   node sync.mjs check   reads both databases and says what would happen
//   node sync.mjs write   does it
// Production is only read: every statement sent to it must be a SELECT, every file request a GET.
// The logs of this public repository are public: print counts and slugs, never users or text.
import { BlockNoteEditor, BlockNoteSchema, createCodeBlockSpec, defaultBlockSpecs } from '@blocknote/core'
import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'

import { convertNote } from './convert.mjs'
import { renderDrawings } from './drawings.mjs'

const PRODUCTION = { bucket: 'ink', database: 'aea2b56e-09bf-4b16-b157-acaed317f04a' }
const PREVIEW = { bucket: 'ink-preview', database: '93dbd054-16cf-417d-b59a-b8ca4e2085cc' }
const API = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}`
const headers = { authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` }
const write = process.argv[2] === 'write'

const query = async (target, sql, params = []) => {
  if (target !== PREVIEW) assert.match(sql, /^SELECT [^;]*$/, 'production is read-only')
  if (!write) assert.match(sql, /^(SELECT|PRAGMA table_info) ?[^;]*$/, 'check only reads')
  const response = await fetch(`${API}/d1/database/${target.database}/query`, {
    body: JSON.stringify({ params, sql }), headers: { ...headers, 'content-type': 'application/json' }, method: 'POST',
  })
  const body = await response.json()
  if (!body.success) throw new Error(`D1 ${response.status}: ${JSON.stringify(body.errors)}`)
  return body.result[0].results
}
const objectUrl = (target, key) => `${API}/r2/buckets/${target.bucket}/objects/${key.split('/').map(encodeURIComponent).join('/')}`
const keyOf = (media) => [media.prefix, media._objectkey, media.filename].filter(Boolean).join('/')

const schema = BlockNoteSchema.create({ blockSpecs: { ...defaultBlockSpecs, codeBlock: createCodeBlockSpec({ defaultLanguage: 'text' }) } })
/** As the editor saves it, without the empty paragraph it adds at the end. */
const editorDocument = (blocks) => {
  const document = JSON.parse(JSON.stringify(BlockNoteEditor.create({ initialContent: blocks, schema }).document))
  while (document.length > 1 && document.at(-1).type === 'paragraph' && !document.at(-1).content.length) document.pop()
  return document
}
/** Every visible character, without white space: must be the same before and after. */
const textOf = (node) => {
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (!node) return ''
  if (typeof node.text === 'string') return node.text
  if (node.type === 'code-block') return (node.filename ?? '') + node.code
  if (node.content?.type === 'tableContent') return textOf(node.content.rows.flatMap((row) => row.cells))
  return textOf(node.content) + textOf(node.children)
}
const bare = (node) => textOf(node).replace(/\s+/g, '')
const codeOf = (nodes, type) => nodes.filter((node) => node.type === type).map((node) => node.code ?? textOf(node.content))

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const newId = () => Array.from({ length: 11 }, () => ALPHABET[randomInt(62)]).join('')

// --- Read and convert
const productionNotes = await query(PRODUCTION, 'SELECT * FROM notes ORDER BY id')
const notes = productionNotes.map((note) => ({ ...note, note: JSON.parse(note.note) }))
const drawings = await renderDrawings(notes)
for (const note of notes) {
  note.blocks = editorDocument(convertNote(note, drawings))
  assert.equal(bare(note.blocks), bare(note.note.root), `text of ${note.slug}`)
  assert.deepEqual(codeOf(note.blocks, 'codeBlock'), codeOf(note.note.root.children, 'code-block'), `code of ${note.slug}`)
  note.title = textOf(note.blocks[0].content).replace(/\s+/g, ' ').trim().slice(0, 200) || 'Untitled'
  note.content = JSON.stringify(note.blocks)
  assert.ok(Buffer.byteLength(note.content) <= 512 * 1024, `size of ${note.slug}`)
}
console.log(`production: ${notes.length} notes converted, ${Object.keys(drawings).length} drawings`)

// --- What is in the preview database
const before = await query(PREVIEW, 'SELECT id, slug, owner_id, length(content) AS size, revision, updated_at FROM notes')
const bySlug = new Map(before.filter((note) => note.slug).map((note) => [note.slug, note]))
console.log(`preview: ${before.length} notes, ${before.filter((note) => note.size > 2).length} with content`)
for (const note of notes) {
  const there = bySlug.get(note.slug)
  console.log(`  ${note.slug}: ${there ? `there, ${there.size ?? 0} bytes, revision ${there.revision}, changed ${there.updated_at}` : 'new'}`)
}

// Owners: the same person in both databases, by username
const authors = await query(PRODUCTION, "SELECT r.parent_id, u.username FROM notes_rels r JOIN users u ON u.id = r.users_id WHERE r.path = 'createdBy'")
const users = await query(PREVIEW, 'SELECT id, username FROM users')
const userIdOf = (username) => users.find((user) => user.username === username)?.id ?? null
const ownerOf = (note) => userIdOf(authors.find((author) => author.parent_id === note.id)?.username)
console.log(`owners found for ${notes.filter((note) => ownerOf(note) !== null).length} of ${notes.length} notes`)

// Covers and icons
const mediaIds = [...new Set(notes.flatMap((note) => [note.cover_id, note.icon_id]).filter(Boolean))]
const media = mediaIds.length ? await query(PRODUCTION, `SELECT * FROM media WHERE id IN (${mediaIds.map(() => '?').join(', ')})`, mediaIds) : []
const previewMedia = await query(PREVIEW, 'SELECT id, filename, filesize FROM media')
const twinOf = (file) => previewMedia.find((other) => other.filename === file.filename)
for (const file of media) {
  const object = await fetch(objectUrl(PRODUCTION, keyOf(file)), { headers })
  assert.ok(object.ok, `image ${file.id}: ${object.status}`)
  file.bytes = Buffer.from(await object.arrayBuffer())
  assert.equal(file.bytes.length, file.filesize, `size of image ${file.id}`)
  const twin = twinOf(file)
  console.log(`  image ${file.id}: ${!twin ? 'to copy' : twin.filesize === file.filesize ? 'already there' : 'another file with this name is there'}`)
}

if (!write) process.exit()

// --- Write to the preview only
const columns = new Set((await query(PREVIEW, 'PRAGMA table_info(media)')).map((column) => column.name))
const newMediaId = new Map()
for (const file of media) {
  const twin = twinOf(file)
  if (twin) {
    assert.equal(twin.filesize, file.filesize, `image ${file.id}: another file has its name`)
    newMediaId.set(file.id, twin.id)
    continue
  }
  const put = await fetch(objectUrl(PREVIEW, keyOf(file)), {
    body: file.bytes, headers: { ...headers, 'content-type': file.mime_type }, method: 'PUT',
  })
  assert.ok(put.ok, `image ${file.id}: ${put.status}`)
  // Folders are not copied
  const kept = Object.keys(file).filter((name) => columns.has(name) && name !== 'id' && !name.startsWith('_h_'))
  const [{ id }] = await query(PREVIEW, `INSERT INTO media (${kept.map((name) => `"${name}"`).join(', ')}) VALUES (${kept.map(() => '?').join(', ')}) RETURNING id`, kept.map((name) => file[name]))
  newMediaId.set(file.id, id)
}

let skipped = 0
for (const note of notes) {
  const there = bySlug.get(note.slug)
  const values = [note.title, note.content, newMediaId.get(note.cover_id) ?? null, note.cover_position, newMediaId.get(note.icon_id) ?? null]
  if (there?.size > 2) {
    // Written in on the preview: not replaced
    skipped += 1
    console.log(`  skipped ${note.slug}`)
  } else if (there) {
    await query(PREVIEW, 'UPDATE notes SET title = ?, content = ?, cover_id = ?, cover_position = ?, icon_id = ?, owner_id = coalesce(owner_id, ?), updated_at = ? WHERE id = ?', [...values, ownerOf(note), note.updated_at, there.id])
  } else {
    const id = newId()
    // Production notes can be opened by anyone with the link: the same as v2's "link"
    await query(PREVIEW, "INSERT INTO notes (id, title, content, cover_id, cover_position, icon_id, owner_id, updated_at, created_at, slug, visibility, shared_access, revision) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'link', 'read', 0)", [id, ...values, ownerOf(note), note.updated_at, note.created_at, note.slug])
    if (ownerOf(note) !== null) {
      for (const path of ['createdBy', 'updatedBy']) await query(PREVIEW, 'INSERT INTO notes_rels (parent_id, path, users_id) VALUES (?, ?, ?)', [id, path, ownerOf(note)])
    }
  }
}

// --- Read back
const after = new Map((await query(PREVIEW, 'SELECT slug, title FROM notes WHERE slug IS NOT NULL')).map((note) => [note.slug, note]))
let same = 0
for (const note of notes) {
  const [row] = await query(PREVIEW, 'SELECT content FROM notes WHERE slug = ?', [note.slug])
  if (row?.content === note.content && after.get(note.slug).title === note.title) same += 1
}
console.log(`done: ${same} of ${notes.length} notes in the preview are the converted production notes, ${skipped} skipped`)
assert.equal(same + skipped, notes.length)
assert.deepEqual(await query(PRODUCTION, 'SELECT * FROM notes ORDER BY id'), productionNotes, 'production changed while copying')
console.log('production: the same as before')
