import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

/**
 * 1. `users.role` (`admin` | `user`, default `user`). The Payload admin is admins-only.
 * 2. Every user that exists before this migration becomes `admin` (until now every user could use the admin).
 */
export async function up({ db, payload }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`users\` ADD \`role\` text DEFAULT 'user' NOT NULL;`)
  await db.run(sql`UPDATE \`users\` SET \`role\` = 'admin';`)
  payload.logger.info('Added users.role; all existing users are now admins.')
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`users\` DROP COLUMN \`role\`;`)
}
