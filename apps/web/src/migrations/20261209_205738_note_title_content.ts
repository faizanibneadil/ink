import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

/**
 * Notes get a `title` (from the note's first block, set by the website) and a `content` (BlockNote's document as JSON).
 * Production's old notes come from `notes_converted` (see the `note_ui_field` migration), and belong to who created them.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`notes\` ADD \`title\` text;`)
  await db.run(sql`ALTER TABLE \`notes\` ADD \`content\` text;`)

  const prepared = await db.all(sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'notes_converted'`)
  if (prepared.length) {
    await db.run(sql`UPDATE \`notes\` SET
      \`title\` = (SELECT c.title FROM notes_converted c WHERE c.id = notes.id),
      \`content\` = (SELECT c.content FROM notes_converted c WHERE c.id = notes.id),
      \`owner_id\` = (SELECT r.users_id FROM notes_rels r WHERE r.parent_id = notes.id AND r.path = 'createdBy');`)
  }
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`notes\` DROP COLUMN \`title\`;`)
  await db.run(sql`ALTER TABLE \`notes\` DROP COLUMN \`content\`;`)
}
