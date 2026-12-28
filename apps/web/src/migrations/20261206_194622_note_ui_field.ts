import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

/**
 * `notes.note` is now a UI field (stores nothing), so its column goes away.
 *
 * Production still has its notes there. They are converted to BlockNote before this runs, into `notes_converted`
 * (`source` is the text that was converted), and the `note_title_content` migration puts them in the notes. This
 * migration stops, with nothing deleted, while a note has no converted copy or was changed after it was converted.
 * `down` adds the column back, empty; the old text stays in `notes_converted.source`.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  const prepared = await db.all(sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'notes_converted'`)
  const missing = await db.all<{ id: number }>(
    prepared.length
      ? sql`SELECT id FROM notes n WHERE NOT EXISTS (SELECT 1 FROM notes_converted c WHERE c.id = n.id AND c.source IS n.note AND c.content IS NOT NULL)`
      : sql`SELECT id FROM notes`,
  )
  if (missing.length) {
    throw new Error(`Notes without an up-to-date converted copy: ${missing.map(({ id }) => id).join(', ')}. Convert them again first; nothing was deleted.`)
  }
  await db.run(sql`ALTER TABLE \`notes\` DROP COLUMN \`note\`;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`notes\` ADD \`note\` text;`)
}
