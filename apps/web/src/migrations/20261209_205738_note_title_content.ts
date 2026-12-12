import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

/**
 * Notes get a `title` (from the note's first block, set by the website) and a `content` (BlockNote's document as JSON).
 * Both are plain nullable columns, so no data needs moving.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`notes\` ADD \`title\` text;`)
  await db.run(sql`ALTER TABLE \`notes\` ADD \`content\` text;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`notes\` DROP COLUMN \`title\`;`)
  await db.run(sql`ALTER TABLE \`notes\` DROP COLUMN \`content\`;`)
}
