import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`notes\` ADD \`shared_access\` text DEFAULT 'read';`)
  await db.run(sql`ALTER TABLE \`notes\` ADD \`revision\` numeric DEFAULT 0;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`notes\` DROP COLUMN \`shared_access\`;`)
  await db.run(sql`ALTER TABLE \`notes\` DROP COLUMN \`revision\`;`)
}
