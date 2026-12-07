import { BrandMark, Sidebar } from '@/components/Frontend/Sidebar'
import { Workspace } from '@/components/Frontend/Workspace'
import { getSiteSettings } from '@/utilities/getSiteSettings'

// The brand comes from the database (the Settings global), so the page is rendered per request, not at build time
export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const { icon, logo } = await getSiteSettings()

  return (
    <Workspace brand={<BrandMark brand={{ icon, logo, name: 'Ink' }} />} sidebar={<Sidebar />} title="Note">
      <article aria-label="Note" className="mx-auto max-w-3xl px-5 pt-10 pb-16 md:px-14 md:pt-18 md:pb-24">
        <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">Note</h1>
      </article>
    </Workspace>
  )
}
