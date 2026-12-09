import { DUMMY_CONTENT } from '@/components/Frontend/dummy-content'
import { NoteEditor } from '@/components/Frontend/NoteEditor'
import { WorkspaceTopBar } from '@/components/Frontend/Workspace'

// The brand comes from the database (the Settings global), so the page is rendered per request, not at build time
export const dynamic = 'force-dynamic'

/** The home page: the static "Getting started" note. Edits are not saved. */
export default function HomePage() {
  return (
    <>
      <WorkspaceTopBar title="Getting started" />
      <article
        aria-label="Note"
        className="mx-auto max-w-3xl px-2 pt-10 pb-16 md:px-6 md:pt-16 md:pb-24"
      >
        <NoteEditor initialContent={DUMMY_CONTENT} />
      </article>
    </>
  )
}
