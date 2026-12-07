import { BrandMark, Sidebar } from '@/components/Frontend/Sidebar'
import { NoteEditor } from '@/components/Frontend/NoteEditor'
import { Workspace } from '@/components/Frontend/Workspace'
import { getSiteSettings } from '@/utilities/getSiteSettings'

// The brand comes from the database (the Settings global), so the page is rendered per request, not at build time
export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const { icon, logo } = await getSiteSettings()

  return (
    <Workspace brand={<BrandMark brand={{ icon, logo, name: 'Ink' }} />} sidebar={<Sidebar />} title="Getting started">
      <article aria-label="Note" className="mx-auto max-w-3xl px-2 pt-10 pb-16 md:px-6 md:pt-16 md:pb-24">
        <NoteEditor />
      </article>
    </Workspace>
  )
}
