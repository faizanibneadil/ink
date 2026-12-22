import type { ReactNode } from 'react'

import { BrandMark, Sidebar } from '@/components/Frontend/Sidebar'
import { Workspace } from '@/components/Frontend/Workspace'
import { getSiteSettings } from '@/utilities/getSiteSettings'

// The brand comes from the database (the Settings global), so the pages are rendered per request, not at build time
export const dynamic = 'force-dynamic'

/**
 * The workspace (sidebar + note panel) around the home page and every note page. A layout, so moving between notes
 * keeps the sidebar as it is (open, its width) instead of rebuilding it. Each page sets the top bar's title with
 * <WorkspaceTopBar>.
 */
export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const { icon, logo } = await getSiteSettings()

  return (
    <Workspace brand={<BrandMark brand={{ icon, logo, name: 'Ink' }} />} sidebar={<Sidebar />}>
      {children}
    </Workspace>
  )
}
