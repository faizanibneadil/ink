import { getCloudflareContext } from '@opennextjs/cloudflare'
import { sqliteD1Adapter } from '@payloadcms/db-d1-sqlite'
import { mcpPlugin } from '@payloadcms/plugin-mcp'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { r2Storage } from '@payloadcms/storage-r2'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import type { GetPlatformProxyOptions } from 'wrangler'

import { isAdminUser, Users } from './collections/Users'
import { Media } from './collections/Media'
import { Folders } from './collections/Folders'
import { Tags } from './collections/Tags'
import { withNoteLimits } from './collections/note-limits'
import { withNoteSaves } from './collections/note-save'
import { Notes } from './collections/notes'
import { NOTE_SECRET_HEADER } from './constants'
import { Settings } from './globals/settings'
import { createCloudflareLogger } from './utilities/cloudflareLogger'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// D1 + R2 bindings: the real ones on the Worker (and in CI migrations), local ones (wrangler, `.wrangler/state`)
// everywhere else. See getCloudflareEnv() below.
const { env: cloudflare, local } = await getCloudflareEnv()

/** Every collection tool of the MCP plugin, turned off: for the collections that are not available over MCP. */
const NO_MCP_COLLECTION_TOOLS = {
  count: false,
  create: false,
  delete: false,
  duplicate: false,
  find: false,
  findDistinct: false,
  getCollectionSchema: false,
  update: false,
} as const

/** An MCP tool only admins get. */
const adminOnlyTool = { access: ({ req }: { req: { user?: unknown } }) => isAdminUser(req.user) }

const cloudflareLogger = createCloudflareLogger() as any // eslint-disable-line @typescript-eslint/no-explicit-any -- PayloadLogger type isn't exported

// Public URL of this deployment, used as Payload's `serverURL` and as the only allowed origin for
// CORS and CSRF:
// - production: `vars.SERVER_URL` in wrangler.jsonc (https://ink.devslix.com)
// - Previews: passed by CI with `wrangler preview --var SERVER_URL:<Preview URL>`
// - local: `SERVER_URL` in .env, defaults to http://localhost:3000 (never the production URL from wrangler.jsonc)
const serverURL = local
  ? process.env.SERVER_URL || 'http://localhost:3000'
  : (cloudflare as { SERVER_URL?: string }).SERVER_URL || process.env.SERVER_URL || ''

// Other sites that embed Ink's note editor (@ink/editor, e.g. a playground) and save notes to this deployment from the
// browser: `CORS_ORIGINS`, comma-separated origins (`https://playground.example.com,http://localhost:4000`). A Worker
// var (wrangler.jsonc `vars` or the dashboard) on Cloudflare, `.env` locally. They may call the API (guest notes with
// their secret header, or an API key) but never use the auth cookie: `csrf` stays this deployment's own URL.
const corsOrigins = (
  (local ? undefined : (cloudflare as { CORS_ORIGINS?: string }).CORS_ORIGINS) ||
  process.env.CORS_ORIGINS ||
  ''
)
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean)

export default buildConfig({
  serverURL,
  // This deployment's own URL (and CORS_ORIGINS) may call the API from a browser (CORS); only its own URL may use the
  // Payload auth cookie (CSRF). Payload also adds `serverURL` to `csrf` itself. The guest note secret header must be
  // allowed for other origins to send it.
  cors: {
    headers: [NOTE_SECRET_HEADER],
    origins: [...new Set([...(serverURL ? [serverURL] : []), ...corsOrigins])],
  },
  csrf: serverURL ? [serverURL] : [],
  routes: {
    admin: '/payload',
    api: '/api',
    graphQL: '/api/graphql',
    graphQLPlayground: '/api/graphql-playground',
  },
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname, './app'),
      importMapFile: path.resolve(dirname, './app/(payload)/payload/importMap.js'),
    },
    meta: { titleSuffix: ' - Ink' },
    components: {
      graphics: {
        Logo: '@/graphics/logo/logo.tsx#Logo',
        Icon: '@/graphics/icon/icon.tsx#Icon',
      },
    },
  },
  // Cloudflare Workers' node:crypto caps PBKDF2 at 100,000 iterations (Payload default is 600,000).
  auth: {
    passwordHashIterations: 100000,
  },
  collections: [Users, Media, Folders, Tags, withNoteLimits(Notes, cloudflare)],
  globals: [Settings],
  editor: lexicalEditor(),
  // On the Worker, read the secret from the `env` binding: depending on how the bundle is chunked this
  // module can be evaluated before `process.env` is populated.
  secret:
    (cloudflare as { PAYLOAD_SECRET?: string }).PAYLOAD_SECRET || process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: withNoteSaves(
    sqliteD1Adapter({
      binding: cloudflare.D1,
      blocksAsJSON: true,
      migrationDir: path.resolve(dirname, 'migrations'),
      // The schema comes from the migrations only, locally too (`pnpm payload migrate`), so local D1 matches production
      push: false,
    }),
  ),
  logger: local ? undefined : cloudflareLogger,
  storage: [
    // Locally the bucket is wrangler's local R2 (`.wrangler/state`)
    r2Storage({
      bucket: cloudflare.R2,
      collections: { media: true },
    }),
  ],
  localization: {
    locales: [{ code: 'en', label: 'English' }],
    fallback: true,
    defaultLocale: 'en',
  },
  plugins: [
    // MCP server at /api/mcp. Clients sign in with OAuth (log in to Ink, click Allow) or a user's API key
    // (`Authorization: users API-Key <key>`). Only admins get tools, only for notes, without delete.
    mcpPlugin({
      collections: {
        notes: {
          tools: {
            count: adminOnlyTool,
            create: {
              ...adminOnlyTool,
              description: 'Create notes. Leave out `id`: the app gives each note its own. The note is at `/<id>`.',
            },
            delete: false,
            duplicate: adminOnlyTool,
            find: adminOnlyTool,
            findDistinct: adminOnlyTool,
            getCollectionSchema: adminOnlyTool,
            update: adminOnlyTool,
          },
        },
        // Not available over MCP
        folders: { tools: NO_MCP_COLLECTION_TOOLS },
        media: { tools: { ...NO_MCP_COLLECTION_TOOLS, getUploadInstructions: false } },
        tags: { tools: NO_MCP_COLLECTION_TOOLS },
        users: { tools: NO_MCP_COLLECTION_TOOLS },
      },
      globals: {
        settings: { tools: { find: false, getGlobalSchema: false, update: false } },
      },
      mcp: {
        serverOptions: {
          serverInfo: {
            name: 'ink',
            title: 'Ink',
            description: 'Ink notes: find, create and update lecture notes.',
            version: '1.0.0',
            websiteUrl: serverURL || undefined,
          },
        },
      },
    }),
  ],
})

/**
 * Always D1 + R2 bindings:
 * - Cloudflare Worker (OpenNext): bindings from `getCloudflareContext`.
 * - CI only (`CLOUDFLARE_REMOTE_BINDINGS=true`, used by `pnpm deploy:migrate` and
 *   `pnpm deploy:migrate:preview`): the Payload CLI reaches the real D1 database through wrangler's
 *   platform proxy.
 * - Everywhere else (local `pnpm dev`, tests, `next build`, Payload CLI): wrangler's platform proxy with
 *   local bindings only (`remoteBindings: false`), stored in `.wrangler/state`. Never the real database,
 *   even though wrangler.jsonc marks D1 as `remote`.
 */
async function getCloudflareEnv(): Promise<{ env: CloudflareEnv; local: boolean }> {
  const isWorker = typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers'
  if (isWorker) {
    return { env: (await getCloudflareContext({ async: true })).env, local: false }
  }

  const remote = process.env.CLOUDFLARE_REMOTE_BINDINGS === 'true'
  // Adapted from the official Payload `with-cloudflare-d1` template.
  // Indirect specifier so the bundler never tries to bundle wrangler.
  const { getPlatformProxy } = await import(
    /* webpackIgnore: true */ `${'__wrangler'.replaceAll('_', '')}`
  )
  const proxy = await getPlatformProxy({
    // `wrangler.preview-migrations.jsonc` for the Preview database, wrangler.jsonc otherwise.
    configPath: process.env.CLOUDFLARE_WRANGLER_CONFIG || undefined,
    environment: process.env.CLOUDFLARE_ENV || undefined,
    remoteBindings: remote,
  } satisfies GetPlatformProxyOptions)
  return { env: proxy.env as CloudflareEnv, local: !remote }
}
