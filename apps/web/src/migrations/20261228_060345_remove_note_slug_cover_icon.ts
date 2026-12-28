import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-d1-sqlite'

/**
 * Notes lose their old address (`slug`), cover, cover position and icon. What was in them is deleted; the pictures
 * themselves stay in `media`.
 *
 * Not the statements Payload generated: D1 ignores `PRAGMA foreign_keys=OFF`, so dropping `notes` would delete every
 * `notes_rels` row (who created a note) with it. The two tables that point to `notes` are copied, pointing to the new
 * one, before the old ones are dropped. SQLite moves their foreign keys along when `__new_notes` gets its name.
 *
 * If a run stops halfway, the next one stops at its first CREATE TABLE: look at the `__new_` tables before dropping
 * them, one may hold the only copy of the notes.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  const run = (statement: string) => db.run(sql.raw(statement))
  const copy = async (table: string, columns: string[], definition: string) => {
    const names = columns.map((column) => `"${column}"`).join(', ')
    await run(`CREATE TABLE \`__new_${table}\` (${definition});`)
    await run(`INSERT INTO \`__new_${table}\` (${names}) SELECT ${names} FROM \`${table}\`;`)
  }

  await copy(
    'notes',
    ['id', 'title', 'content', 'visibility', 'shared_access', 'revision', 'owner_id', 'secret', 'updated_at', 'created_at'],
    `\`id\` text PRIMARY KEY NOT NULL,
  	\`title\` text,
  	\`content\` text,
  	\`visibility\` text DEFAULT 'private',
  	\`shared_access\` text DEFAULT 'read',
  	\`revision\` numeric DEFAULT 0,
  	\`owner_id\` integer,
  	\`secret\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`owner_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE set null`,
  )
  await copy(
    'notes_rels',
    ['id', 'order', 'parent_id', 'path', 'users_id'],
    `\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` text NOT NULL,
  	\`path\` text NOT NULL,
  	\`users_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`__new_notes\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade`,
  )
  await copy(
    'payload_locked_documents_rels',
    ['id', 'order', 'parent_id', 'path', 'users_id', 'media_id', 'folders_id', 'tags_id', 'notes_id'],
    `\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`users_id\` integer,
  	\`media_id\` integer,
  	\`folders_id\` integer,
  	\`tags_id\` integer,
  	\`notes_id\` text,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`folders_id\`) REFERENCES \`folders\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`tags_id\`) REFERENCES \`tags\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`notes_id\`) REFERENCES \`__new_notes\`(\`id\`) ON UPDATE no action ON DELETE cascade`,
  )

  // The ones that point to `notes` first
  for (const table of ['payload_locked_documents_rels', 'notes_rels', 'notes']) {
    await run(`DROP TABLE \`${table}\`;`)
  }
  for (const table of ['notes', 'notes_rels', 'payload_locked_documents_rels']) {
    await run(`ALTER TABLE \`__new_${table}\` RENAME TO \`${table}\`;`)
  }

  for (const [table, indexes] of [
    ['notes', { created_at: 'created_at', owner: 'owner_id', secret: 'secret', updated_at: 'updated_at', visibility: 'visibility' }],
    ['notes_rels', { order: 'order', parent: 'parent_id', path: 'path', users_id: 'users_id' }],
    [
      'payload_locked_documents_rels',
      {
        folders_id: 'folders_id',
        media_id: 'media_id',
        notes_id: 'notes_id',
        order: 'order',
        parent: 'parent_id',
        path: 'path',
        tags_id: 'tags_id',
        users_id: 'users_id',
      },
    ],
  ] as const) {
    for (const [index, column] of Object.entries(indexes)) {
      await run(`CREATE INDEX \`${table}_${index}_idx\` ON \`${table}\` (\`${column}\`);`)
    }
  }
}

/** The columns come back empty. */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`notes\` ADD \`slug\` text;`)
  await db.run(sql`ALTER TABLE \`notes\` ADD \`cover_id\` integer REFERENCES media(id) ON DELETE set null;`)
  await db.run(sql`ALTER TABLE \`notes\` ADD \`cover_position\` numeric DEFAULT 50;`)
  await db.run(sql`ALTER TABLE \`notes\` ADD \`icon_id\` integer REFERENCES media(id) ON DELETE set null;`)
  await db.run(sql`CREATE UNIQUE INDEX \`notes_slug_idx\` ON \`notes\` (\`slug\`);`)
  await db.run(sql`CREATE INDEX \`notes_cover_idx\` ON \`notes\` (\`cover_id\`);`)
  await db.run(sql`CREATE INDEX \`notes_icon_idx\` ON \`notes\` (\`icon_id\`);`)
}
