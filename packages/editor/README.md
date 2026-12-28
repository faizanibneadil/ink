# @ink/editor

Ink's note editor for any React app: BlockNote with shadcn/ui, Shiki code blocks, Mermaid diagrams, fonts, Notion-like
tables and the note toolbar. Connected to [Ink](https://ink.devslix.com) by default: what is written is saved as an Ink note, and
opens in Ink's own editor with every block intact. Built for places like a playground's theory panel.

## What it exports

| Import | What |
| --- | --- |
| `InkNoteEditor` | The editor connected to Ink: loads a note (`noteId`) or creates one on the first change, then autosaves. `options` sets the Ink URL and headers. |
| `NoteEditor` | The editor alone (you handle `onChange`), loaded in the browser only. `noteLinks` (from `createInkClient().noteLinks()`) lets a note link to others. |
| `createInkClient` | Only for calling Ink's API yourself (InkNoteEditor does not need it): `createNote`, `getNote`, `saveNote`, `listMyNotes`, `noteLinks`, `claimGuestNotes`, `syncUnsavedNotes`, `upgradeGuestNotes`, `getMe`. |
| `useNoteAutosave` | The autosave behind both Ink and `InkNoteEditor`: debounced, one save at a time, saves on tab close, retry. Ink answers 429 to too many new notes or saves in a minute (`limited`, saved again by itself) and takes at most 1 MB per note (`too-large`). A backend that forwards all its visitors to Ink counts as one visitor. |
| `@ink/editor/editor` | `Editor`, the component itself (eager; needs the DOM). |
| `@ink/editor/constants` | Server-safe constants (`INK_URL`, `NOTE_SECRET_HEADER`, ...). |
| `@ink/editor/styles.css` | The editor's CSS (reads your shadcn theme variables). |

## Use it in another project

Requirements: React 19, Tailwind CSS v4 and a shadcn theme (the editor uses its CSS variables: `--background`,
`--foreground`, `--muted`, `--border`, `--primary`, `--font-sans`, ...).

1. Install it. It is not on npm yet: build and pack it from this repo (`pnpm --filter @ink/editor build`, then
   `pnpm pack` in `packages/editor`) and install the `.tgz`, or publish it to a registry with `pnpm publish`
   (it publishes `dist/`; the private `@ink/ui` is bundled in).

2. In your global CSS, after Tailwind:

   ```css
   @import 'tailwindcss';
   @import '@ink/editor/styles.css';
   /* The editor's Tailwind classes (paths from this CSS file to node_modules) */
   @source '../node_modules/@ink/editor/dist';
   @source '../node_modules/@blocknote/shadcn';
   ```

3. Render it. No setup needed: by default notes are saved on Ink (https://ink.devslix.com) as guest notes, kept in
   this browser with their secret.

   ```tsx
   'use client'
   import { InkNoteEditor } from '@ink/editor'

   export function TheoryPanel({ noteId, onNoteId }: { noteId?: string; onNoteId: (id: string) => void }) {
     return (
       <InkNoteEditor
         noteId={noteId}                         // edit an existing Ink note, or leave it out for a new one
         onNoteCreated={({ id }) => onNoteId(id)} // store the id with your question / solution
       />
     )
   }
   ```

   To change where or how notes are saved, pass `options` (the same options as `createInkClient`: `baseUrl`,
   `headers`, `credentials`). An inline object is fine; the editor reconnects only when a value changes.

   ```tsx
   <InkNoteEditor options={{ baseUrl: 'http://localhost:3000' }} noteId={noteId} />
   ```

4. Allow your site's origin on Ink: add it to `CORS_ORIGINS` (comma-separated) on the Ink Worker (Cloudflare dashboard
   or `vars` in `apps/web/wrangler.jsonc`), and in `apps/web/.env` locally. Without it the browser blocks the requests.

### Links to other notes

Typing `#` in a note opens a searchable list of the visitor's other notes: an Ink user's own notes, loaded page by page
as the list is scrolled, or a guest's notes in this browser. The one picked becomes a link in the text, saved as
`{ type: 'noteLink', props: { noteId, title } }`. `# ` still makes a heading. Readers may open a linked note only if
they could anyway, but they do see its title. `InkNoteEditor` has this built in; `NoteEditor` needs `noteLinks`.

### Diagrams

Nothing to set up: type `/diagram`, or paste a ` ```mermaid ` block. Clicking a diagram opens its
[Mermaid](https://mermaid.js.org) source. It is BlockNote's
[diagram block](https://www.blocknotejs.org/docs/features/blocks/diagrams), saved in the note as that source
and drawn in the browser, in your shadcn theme's colours. Pictures from other sites (`A@{ img: ... }`) are not loaded.

### Notes in a user's account

Without credentials, notes are **guest notes**: anyone with the note's secret (kept in this browser) can edit it, and
a user who logs in to Ink on the same site can claim them (`createInkClient().claimGuestNotes()`). To create notes in an Ink
account, send an Ink API key (Payload: `Authorization: users API-Key <key>`):

```tsx
<InkNoteEditor options={{ baseUrl: '/api/ink', headers: { Authorization: `users API-Key ${key}` } }} />
```

Keep keys on a server: point `baseUrl` at your own backend route that adds the header and forwards to Ink, rather
than shipping a key to the browser.

A new note is Private: only requests with its account's key (or a guest note's secret) read it by its id. To show it to
others, its owner, or the guest who made it, picks Link in Ink's Share: it is then readable by its id, and never listed. Share also says whether others may only read it (the default) or change its text too.

## Develop

Inside this workspace the app imports `src/` directly (Next.js transpiles it), so there is nothing to build while
working on Ink.

```bash
pnpm --filter @ink/editor test       # unit tests (vitest + happy-dom)
pnpm --filter @ink/editor typecheck
pnpm --filter @ink/editor lint
pnpm --filter @ink/editor build      # dist/ for other projects (tsup)
```
