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
import { Notes } from './collections/notes'
import { Settings } from './globals/settings'
import { createCloudflareLogger } from './utilities/cloudflareLogger'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// D1 + R2 bindings: the real ones on the Worker (and in CI migrations), local ones (wrangler, `.wrangler/state`)
// everywhere else. See getCloudflareEnv() below.
const { env: cloudflare, local } = await getCloudflareEnv()

const cloudflareLogger = createCloudflareLogger() as any // eslint-disable-line @typescript-eslint/no-explicit-any -- PayloadLogger type isn't exported

// Public URL of this deployment, used as Payload's `serverURL` and as the only allowed origin for
// CORS and CSRF:
// - production: `vars.SERVER_URL` in wrangler.jsonc (https://ink.devslix.com)
// - Previews: passed by CI with `wrangler preview --var SERVER_URL:<Preview URL>`
// - local: `SERVER_URL` in .env, defaults to http://localhost:3000 (never the production URL from wrangler.jsonc)
const serverURL = local
  ? process.env.SERVER_URL || 'http://localhost:3000'
  : (cloudflare as { SERVER_URL?: string }).SERVER_URL || process.env.SERVER_URL || ''

export default buildConfig({
  serverURL,
  // Only this deployment's own URL may call the API from a browser (CORS) or use the Payload auth
  // cookie (CSRF). Payload also adds `serverURL` to `csrf` itself.
  cors: serverURL ? [serverURL] : [],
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
        Logo: "@/graphics/logo/logo.tsx#Logo",
        Icon: "@/graphics/icon/icon.tsx#Icon"
      }
    }
  },
  // Cloudflare Workers' node:crypto caps PBKDF2 at 100,000 iterations (Payload default is 600,000).
  auth: {
    passwordHashIterations: 100000,
  },
  collections: [Users, Media, Folders, Tags, Notes],
  globals: [Settings],
  editor: lexicalEditor({
    features: ({ defaultFeatures }) => {
      return [...defaultFeatures]
    }
  }),
  // On the Worker, read the secret from the `env` binding: depending on how the bundle is chunked this
  // module can be evaluated before `process.env` is populated.
  secret: (cloudflare as { PAYLOAD_SECRET?: string }).PAYLOAD_SECRET || process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: sqliteD1Adapter({
    binding: cloudflare.D1,
    blocksAsJSON: true,
    migrationDir: path.resolve(dirname, 'migrations'),
    // The schema comes from the migrations only, locally too (`pnpm payload migrate`), so local D1 matches production
    push: false,
  }),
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
            count: { access: ({ req }) => isAdminUser(req.user) },
            create: {
              access: ({ req }) => isAdminUser(req.user),
              description: 'Create notes. Send a `slug` (cleaned up by the app, see src/collections/note-slug.ts).',
            },
            delete: false,
            duplicate: { access: ({ req }) => isAdminUser(req.user) },
            find: { access: ({ req }) => isAdminUser(req.user) },
            findDistinct: { access: ({ req }) => isAdminUser(req.user) },
            getCollectionSchema: { access: ({ req }) => isAdminUser(req.user) },
            update: { access: ({ req }) => isAdminUser(req.user) },
          },
        },
        // Not available over MCP
        folders: {
          tools: {
            count: false,
            create: false,
            delete: false,
            duplicate: false,
            find: false,
            findDistinct: false,
            getCollectionSchema: false,
            update: false,
          },
        },
        media: {
          tools: {
            count: false,
            create: false,
            delete: false,
            duplicate: false,
            find: false,
            findDistinct: false,
            getCollectionSchema: false,
            getUploadInstructions: false,
            update: false,
          },
        },
        tags: {
          tools: {
            count: false,
            create: false,
            delete: false,
            duplicate: false,
            find: false,
            findDistinct: false,
            getCollectionSchema: false,
            update: false,
          },
        },
        users: {
          tools: {
            count: false,
            create: false,
            delete: false,
            duplicate: false,
            find: false,
            findDistinct: false,
            getCollectionSchema: false,
            update: false,
          },
        },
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
