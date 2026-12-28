# Ink monorepo

A [pnpm workspace](https://pnpm.io/workspaces) with **one app** and the packages it is built from.
Ink is still a single Next.js + Payload app with a single deployment (one Cloudflare Worker): the website, the
Payload admin and the API all live in `apps/web`. The workspace only splits out code that is shared or reused
elsewhere.

| Path | Package | What it is |
| --- | --- | --- |
| `apps/web` | `@ink/web` | The Ink app: Next.js + Payload on Cloudflare Workers (D1 + R2). See [apps/web/README.md](apps/web/README.md). |
| `packages/editor` | `@ink/editor` | Ink's note editor as an installable package, connected to Ink by default (e.g. a playground's theory panel). See [packages/editor/README.md](packages/editor/README.md). |
| `packages/ui` | `@ink/ui` | The shadcn/ui components (base-vega, Base UI) the app and the editor share. |
| `packages/tsconfig` | `@ink/tsconfig` | Shared TypeScript configs: `base.json`, `nextjs.json` (the app), `react-library.json` (packages). |
| `packages/eslint-config` | `@ink/eslint-config` | Shared ESLint flat configs: `base`, `next` (the app), `react-library` (packages). |

## Development

```bash
pnpm install                     # installs every workspace package
cp apps/web/.env.example apps/web/.env   # set PAYLOAD_SECRET
pnpm payload migrate             # creates the local D1 tables
pnpm dev                         # http://localhost:3000
```

Root scripts run across the workspace or forward to the app:

| Script | Does |
| --- | --- |
| `pnpm dev`, `pnpm build`, `pnpm build:cloudflare` | The app's scripts (`pnpm --filter @ink/web ...`) |
| `pnpm typecheck`, `pnpm lint` | Every package that has the script |
| `pnpm test`, `pnpm test:int`, `pnpm test:e2e` | The app's tests |
| `pnpm test:packages` | The packages' unit tests |
| `pnpm format` | oxfmt (root `oxfmt.config.ts`) |

Add a shadcn component to the shared package from `packages/ui` (`pnpm dlx shadcn add <name>`); its `components.json`
puts it in `packages/ui/src/components`.

Run any other app script with `pnpm --filter @ink/web <script>` (or from `apps/web`).

## CI/CD

`.github/workflows/deploy.yml` builds and deploys `apps/web` (its steps run in that folder); see
[apps/web/README.md](apps/web/README.md#cicd-githubworkflowsdeployyml).
