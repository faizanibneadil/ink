# Payload Blank Template

This Next.js template comes configured with the bare minimum to get started on anything you need.

## Quick start

This template can be deployed directly from our Cloud hosting and it will setup MongoDB and cloud S3 object storage for media.

## Quick Start - local setup

To spin up this template locally, follow these steps:

### Clone

After you click the `Deploy` button above, you'll want to have standalone copy of this repo on your machine. If you've already cloned this repo, skip to [Development](#development).

### Development

1. First [clone the repo](#clone) if you have not done so already
2. `cd my-project && cp .env.example .env` to copy the example environment variables. Set `PAYLOAD_SECRET`. The database is a local D1 (see [Deployment](#deployment-cloudflare-workers--d1--r2)); run `pnpm payload migrate` once to create its tables.

3. `pnpm install && pnpm dev` to install dependencies and start the dev server
4. open `http://localhost:3000` to open the app in your browser

That's it! The website is at http://localhost:3000 (`src/app/(frontend)`) and the Payload admin at http://localhost:3000/payload (`src/app/(payload)`, admins only). Changes made in `./src` will be reflected in your app. Follow the on-screen instructions to login and create your first admin user. Then check out [Production](#production) once you're ready to build and serve your app, and [Deployment](#deployment) when you're ready to go live.

## Production

To build and serve the template in production mode, run `pnpm build && pnpm start`.

## How it works

The Payload config is tailored specifically to the needs of most websites. It is pre-configured in the following ways:

### Collections

See the [Collections](https://payloadcms.com/docs/configuration/collections) docs for details on how to extend this functionality.

- #### Users (Authentication)

  Users are auth-enabled collections that have access to the admin panel.

  For additional help, see the official [Auth Example](https://github.com/payloadcms/payload/tree/main/examples/auth) or the [Authentication](https://payloadcms.com/docs/authentication/overview#authentication-overview) docs.

- #### Media

  This is the uploads enabled collection. It features pre-configured sizes, focal point and manual resizing to help you manage your pictures.

## Questions

If you have any issues or questions, reach out to us on [Discord](https://discord.com/invite/payload) or start a [GitHub discussion](https://github.com/payloadcms/payload/discussions).
# ink

## Deployment (Cloudflare Workers + D1 + R2)

Production runs on a Cloudflare Worker, with **D1** as the database and **R2** for media.
D1 is the only database. Local development (`pnpm dev`) and the tests use wrangler's local D1 and R2
(stored in `.wrangler/state`), never the real ones.

| | Local (`pnpm dev`) | Cloudflare Worker |
| --- | --- | --- |
| Database | `@payloadcms/db-d1-sqlite`, local D1 (`.wrangler/state`) | `@payloadcms/db-d1-sqlite` (binding `D1`) |
| Media | `@payloadcms/storage-r2`, local R2 (`.wrangler/state`) | `@payloadcms/storage-r2` (binding `R2`) |
| Env | `.env` / `process.env` | GitHub secrets → Worker secrets |

How it works (based on Payload's official
[`with-cloudflare-d1`](https://github.com/payloadcms/payload/tree/main/templates/with-cloudflare-d1) template):

- The app is built for Workers with [OpenNext](https://opennext.js.org/cloudflare)
  (`pnpm build:cloudflare` → `opennextjs-cloudflare build`, output in `.open-next/`).
- `getCloudflareEnv()` in `src/payload.config.ts` returns the `D1` / `R2` bindings from
  `getCloudflareContext()` when running on the Worker. Everywhere else it gets local bindings from
  wrangler's `getPlatformProxy` (`remoteBindings: false`). In CI, `CLOUDFLARE_REMOTE_BINDINGS=true` lets the Payload CLI
  (`pnpm deploy:migrate`) reach the real D1 database through wrangler.
- `cloudflare-env.d.ts` holds the binding types, regenerate it with `pnpm generate:types:cloudflare`
  after changing `wrangler.jsonc`.
- `src/lib/patch-pbkdf2.ts` clamps PBKDF2 iterations to 100,000 (the Workers limit).

### CI/CD (`.github/workflows/deploy.yml`)

- **Push to `main`** → build → run Payload migrations on D1 → `wrangler deploy` (production).
- **Push to any other branch** → build → run Payload migrations on the Preview D1 database →
  `wrangler preview --name <branch>` ([Worker Previews](https://developers.cloudflare.com/workers/previews/)).
  The Preview URL (`https://<branch>-ink.<subdomain>.workers.dev`) is shown in the GitHub Actions
  run summary and posted on the branch's pull request, if one is open. The branch name is turned
  into a valid Preview name by `.github/scripts/preview-name.sh` (e.g. `claude/foo` → `claude-foo`).
- **Branch deleted** → `wrangler preview delete` removes that branch's Preview.

Previews do not use production data: the `previews` block in `wrangler.jsonc` binds them to the
`ink-preview` D1 database and the `ink-preview` R2 bucket, shared by all Previews.
`wrangler.preview-migrations.jsonc` points the Payload CLI at the same database
(`pnpm deploy:migrate:preview`); keep both files in sync.

### One-time setup

1. Cloudflare account on the **Workers Paid** plan (the Worker bundle is ~7 MB gzipped, above the
   3 MB free-plan limit).
2. D1 database `ink` and R2 bucket `ink` for production, D1 database `ink-preview` and R2 bucket
   `ink-preview` for Previews (already created, configured in `wrangler.jsonc`).
3. Cloudflare API token (My Profile → API Tokens → Create Token → Custom token) with:
   Account → **Workers Scripts: Edit**, **D1: Edit**, **Workers R2 Storage: Edit**;
   Zone `devslix.com` → **Workers Routes: Edit**, **DNS: Edit**, **Zone: Read**.
4. GitHub → Settings → Secrets and variables → Actions → Secrets:
   `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `PAYLOAD_SECRET`.
5. Push to `main`. The Worker is deployed and attached to **https://ink.devslix.com**.

### Sign in with Google

The login page shows **Continue with Google** when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set
(GitHub Actions secrets for production and Previews, `.env` locally). The flow is in
`src/collections/users/google-auth.ts`; a new Google account gets a `user` with a username made from its email,
and an existing user with the same email is linked to it.

In Google Cloud Console → APIs & Services → Credentials, the "Web application" OAuth client must list every
site's callback under **Authorized redirect URIs**:

- `https://ink.devslix.com/api/users/auth/google/callback`
- `https://<preview>-ink.faizanibneadil1.workers.dev/api/users/auth/google/callback` (one per Preview)
- `http://localhost:3000/api/users/auth/google/callback`

### `serverURL`, CORS and CSRF

`src/payload.config.ts` sets Payload's `serverURL` from `SERVER_URL` and allows only that origin (plus
`CORS_ORIGINS`, below) for CORS (`cors`) and for the Payload auth cookie (`csrf`). Requests from any other origin get no CORS
headers, and the auth cookie is ignored for them.

| Environment | `SERVER_URL` | Set in |
| --- | --- | --- |
| Production | `https://ink.devslix.com` | `vars` in `wrangler.jsonc` |
| Preview | `https://<preview>-ink.faizanibneadil1.workers.dev` | CI: `wrangler preview --var SERVER_URL:...` |
| Local | `http://localhost:3000` (default) | `.env` |

Sites that embed `@ink/editor` (e.g. a playground) and save notes here from the browser are added with
`CORS_ORIGINS` (comma-separated origins; a Worker var in production / Previews, `.env` locally). They get CORS
(guest note secret header included) but never the auth cookie: `csrf` stays `SERVER_URL` only.

Logged-in admin use therefore only works on that URL: in production on `ink.devslix.com` (not on
`ink.faizanibneadil1.workers.dev`), and for a Preview on its stable Preview URL (not on the unique
per-deployment URLs). The workers.dev subdomain is `WORKERS_SUBDOMAIN` in the workflow.

### Changing the schema

Locally Payload pushes schema changes to SQLite automatically. D1 only changes through migrations,
so after changing collections, globals or fields run:

```bash
pnpm payload migrate:create <name>
```

and commit the new files in `src/migrations`. Every Preview deploy applies them to the Preview
database, and the next push to `main` applies them to the production D1 database.
