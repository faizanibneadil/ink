import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  // Public is gone from Share; these notes stay open at their links
  await db.run(sql`UPDATE \`notes\` SET \`visibility\` = 'link' WHERE \`visibility\` = 'public';`)
}

export async function down(_: MigrateDownArgs): Promise<void> {
  // Which notes were Public is not kept
}
