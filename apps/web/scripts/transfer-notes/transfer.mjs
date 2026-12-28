// After ink-v2 is live on main: copies the preview database's notes (not the guest notes made while testing) to production.
//   node transfer.mjs check   reads both, writes nothing
//   node transfer.mjs write   does it (production only; the preview is only read)
// The merge leaves production's old notes as empty rows; they are deleted once the preview's notes are in.
// The logs of this public repository are public: print counts and ids, never users or text.
import assert from 'node:assert/strict'

const PRODUCTION = process.env.LOCAL_PRODUCTION ?? 'aea2b56e-09bf-4b16-b157-acaed317f04a'
const PREVIEW = process.env.LOCAL_PREVIEW ?? '93dbd054-16cf-417d-b59a-b8ca4e2085cc'
const write = process.argv[2] === 'write'
const sqlite = process.env.LOCAL_PRODUCTION && (await import('node:sqlite'))

const query = async (database, sql, params = []) => {
  if (database === PREVIEW || !write) assert.match(sql, /^SELECT /, 'only production, and only in write mode, is written to')
  if (sqlite) {
    const db = new sqlite.DatabaseSync(database)
    try { return db.prepare(sql).all(...params) } finally { db.close() }
  }
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/d1/database/${database}/query`, {
    body: JSON.stringify({ params, sql }),
    headers: { authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, 'content-type': 'application/json' },
    method: 'POST',
  })
  const body = await response.json()
  if (!body.success) throw new Error(`D1 ${response.status}: ${JSON.stringify(body.errors)}`)
  return body.result[0].results
}

const columnsOf = async (database) => (await query(database, "SELECT name FROM pragma_table_info('notes')")).map(({ name }) => name).sort()
const columns = await columnsOf(PREVIEW)
assert.deepEqual(await columnsOf(PRODUCTION), columns, 'the two notes tables differ: is ink-v2 deployed on main?')

const ids = (await query(PREVIEW, 'SELECT id FROM notes WHERE secret IS NULL ORDER BY created_at')).map(({ id }) => id)
assert.ok(ids.length, 'no notes in the preview')

// The same person has another number in each database: matched by username
const previewUsers = await query(PREVIEW, 'SELECT id, username FROM users WHERE id IN (SELECT owner_id FROM notes UNION SELECT users_id FROM notes_rels)')
const productionUsers = await query(PRODUCTION, 'SELECT id, username FROM users')
const userId = new Map(previewUsers.map((user) => [user.id, productionUsers.find((other) => other.username === user.username)?.id]))
assert.ok([...userId.values()].every(Boolean), 'a note belongs to a user who is not in production')

const [{ empty, total }] = await query(PRODUCTION, 'SELECT count(*) AS total, count(*) FILTER (WHERE content IS NULL) AS empty FROM notes')
console.log(`preview: ${ids.length} notes; production: ${total} notes, ${empty} of them empty`)
if (!write) process.exit()

const names = columns.map((column) => `"${column}"`).join(', ')
const read = async (database, id) => (await query(database, `SELECT ${names} FROM notes WHERE id = ?`, [id]))[0]
for (const id of ids) {
  const note = await read(PREVIEW, id)
  const expected = { ...note, owner_id: userId.get(note.owner_id) ?? null }
  const there = await read(PRODUCTION, id)
  if (!there) {
    await query(PRODUCTION, `INSERT INTO notes (${names}) VALUES (${columns.map(() => '?').join(', ')})`, columns.map((column) => expected[column]))
    assert.deepEqual({ ...(await read(PRODUCTION, id)) }, expected, `note ${id} was not copied exactly`)
  }
  const rels = await query(PREVIEW, 'SELECT "order", path, users_id FROM notes_rels WHERE parent_id = ?', [id])
  for (const rel of rels) {
    await query(PRODUCTION, 'INSERT INTO notes_rels ("order", parent_id, path, users_id) SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM notes_rels WHERE parent_id = ? AND path = ?)', [rel.order, id, rel.path, userId.get(rel.users_id), id, rel.path])
  }
}

// Only now, with every note in: the empty rows the merge left (made before the newest note that was moved)
const removed = await query(PRODUCTION, `DELETE FROM notes WHERE content IS NULL AND title IS NULL AND id NOT IN (${ids.map((id) => `'${id.replace(/[^0-9A-Za-z]/g, '')}'`).join(', ')}) AND created_at <= ? RETURNING id`, [(await query(PREVIEW, 'SELECT max(created_at) AS newest FROM notes WHERE secret IS NULL'))[0].newest])
console.log(`done: ${ids.length} notes are in production, ${removed.length} empty rows removed`)
