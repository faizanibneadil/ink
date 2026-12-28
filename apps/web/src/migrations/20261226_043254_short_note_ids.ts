import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-d1-sqlite'

/** One random letter or number, by SQLite (the same 62 as src/utilities/note-id.ts). */
const RANDOM_CHARACTER = `substr('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', (random() & 9223372036854775807) % 62 + 1, 1)`

/**
 * Builds `notes` again with another type of id, and the two tables that point to it.
 *
 * Not the statements Payload generated: D1 ignores `PRAGMA foreign_keys=OFF`, so dropping `notes` would delete every
 * `notes_rels` row (who created a note) with it. Both tables are copied, pointing to the new notes, before the old
 * ones are dropped. SQLite moves their foreign keys along when `__new_notes` gets its name.
 *
 * If a run stops halfway, the next one stops at its first CREATE TABLE: look at the `__new_` tables before dropping
 * them, one may hold the only copy of the notes.
 */
const rebuild = async (
  db: MigrateUpArgs['db'],
  { idType, newId, slug }: { idType: 'integer' | 'text'; newId: string; slug: { column: string; value: string } },
) => {
  const run = (statement: string) => db.run(sql.raw(statement))

  await run(`CREATE TABLE \`__note_ids\` (\`old_id\` ${idType === 'text' ? 'integer' : 'text'} PRIMARY KEY NOT NULL, \`new_id\` ${idType} NOT NULL UNIQUE);`)
  await run(`INSERT INTO \`__note_ids\` ("old_id", "new_id") SELECT "id", ${newId} FROM \`notes\`;`)

  await run(`CREATE TABLE \`__new_notes\` (
  	\`id\` ${idType} PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`content\` text,
  	\`slug\` ${slug.column},
  	\`visibility\` text DEFAULT 'private',
  	\`cover_id\` integer,
  	\`cover_position\` numeric DEFAULT 50,
  	\`icon_id\` integer,
  	\`owner_id\` integer,
  	\`secret\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`cover_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`icon_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`owner_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE set null
  );`)
  await run(`INSERT INTO \`__new_notes\` ("id", "title", "content", "slug", "visibility", "cover_id", "cover_position", "icon_id", "owner_id", "secret", "updated_at", "created_at")
    SELECT m."new_id", n."title", n."content", ${slug.value}, n."visibility", n."cover_id", n."cover_position", n."icon_id", n."owner_id", n."secret", n."updated_at", n."created_at"
    FROM \`notes\` n JOIN \`__note_ids\` m ON m."old_id" = n."id";`)

  await run(`CREATE TABLE \`__new_notes_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` ${idType} NOT NULL,
  	\`path\` text NOT NULL,
  	\`users_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`__new_notes\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );`)
  await run(`INSERT INTO \`__new_notes_rels\` ("id", "order", "parent_id", "path", "users_id")
    SELECT r."id", r."order", m."new_id", r."path", r."users_id"
    FROM \`notes_rels\` r JOIN \`__note_ids\` m ON m."old_id" = r."parent_id";`)

  await run(`CREATE TABLE \`__new_payload_locked_documents_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`users_id\` integer,
  	\`media_id\` integer,
  	\`folders_id\` integer,
  	\`tags_id\` integer,
  	\`notes_id\` ${idType},
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`folders_id\`) REFERENCES \`folders\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`tags_id\`) REFERENCES \`tags\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`notes_id\`) REFERENCES \`__new_notes\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );`)
  await run(`INSERT INTO \`__new_payload_locked_documents_rels\` ("id", "order", "parent_id", "path", "users_id", "media_id", "folders_id", "tags_id", "notes_id")
    SELECT r."id", r."order", r."parent_id", r."path", r."users_id", r."media_id", r."folders_id", r."tags_id", m."new_id"
    FROM \`payload_locked_documents_rels\` r LEFT JOIN \`__note_ids\` m ON m."old_id" = r."notes_id";`)

  await run('DROP TABLE `payload_locked_documents_rels`;')
  await run('DROP TABLE `notes_rels`;')
  await run('DROP TABLE `notes`;')
  await run('ALTER TABLE `__new_notes` RENAME TO `notes`;')
  await run('ALTER TABLE `__new_notes_rels` RENAME TO `notes_rels`;')
  await run('ALTER TABLE `__new_payload_locked_documents_rels` RENAME TO `payload_locked_documents_rels`;')
  await run('DROP TABLE `__note_ids`;')

  await run('CREATE UNIQUE INDEX `notes_slug_idx` ON `notes` (`slug`);')
  for (const [index, column] of [
    ['visibility', 'visibility'],
    ['cover', 'cover_id'],
    ['icon', 'icon_id'],
    ['owner', 'owner_id'],
    ['secret', 'secret'],
    ['updated_at', 'updated_at'],
    ['created_at', 'created_at'],
  ]) {
    await run(`CREATE INDEX \`notes_${index}_idx\` ON \`notes\` (\`${column}\`);`)
  }
  for (const [table, columns] of [
    ['notes_rels', ['users_id']],
    ['payload_locked_documents_rels', ['users_id', 'media_id', 'folders_id', 'tags_id', 'notes_id']],
  ] as const) {
    await run(`CREATE INDEX \`${table}_order_idx\` ON \`${table}\` (\`order\`);`)
    await run(`CREATE INDEX \`${table}_parent_idx\` ON \`${table}\` (\`parent_id\`);`)
    await run(`CREATE INDEX \`${table}_path_idx\` ON \`${table}\` (\`path\`);`)
    for (const column of columns) {
      await run(`CREATE INDEX \`${table}_${column}_idx\` ON \`${table}\` (\`${column}\`);`)
    }
  }
}

/**
 * Every note gets a random id of 11 letters and numbers in place of its number. Its slug stays, so links people have
 * still lead to it (src/app/(frontend)/[noteId]/page.tsx); new notes have none.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await rebuild(db, {
    idType: 'text',
    newId: Array(11).fill(RANDOM_CHARACTER).join(' || '),
    slug: { column: 'text', value: 'n."slug"' },
  })
}

/** Numbers again, oldest note first. They are not the numbers from before, and `/<id>` links stop working. */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await rebuild(db, {
    idType: 'integer',
    newId: 'row_number() OVER (ORDER BY "created_at", "id")',
    slug: { column: 'text NOT NULL', value: `coalesce(n."slug", 'note-' || lower(n."id"))` },
  })
}
