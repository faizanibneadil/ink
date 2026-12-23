import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`notes\` ADD \`visibility\` text DEFAULT 'private';`)
  await db.run(sql`CREATE INDEX \`notes_visibility_idx\` ON \`notes\` (\`visibility\`);`)
  // Account notes could be opened by anyone until now, so their links keep working; guest notes stay private
  await db.run(sql`UPDATE \`notes\` SET \`visibility\` = 'link' WHERE \`secret\` IS NULL;`)
  // `/search` is a page of the site now, not a note's address
  await db.run(sql`UPDATE \`notes\` SET \`slug\` = 'search-' || \`id\` WHERE \`slug\` = 'search';`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX \`notes_visibility_idx\`;`)
  await db.run(sql`ALTER TABLE \`notes\` DROP COLUMN \`visibility\`;`)
}
