import { File01Icon, Settings01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { Workspace } from '@/components/Frontend/Workspace'

const Sidebar = () => (
  // min-w keeps the content's width while the panel closes, instead of squeezing the text
  <nav aria-label="Sidebar" className="flex h-full min-w-[200px] flex-col gap-4 p-3">
    <div className="flex items-center gap-2 px-1 pt-1">
      <span
        aria-hidden="true"
        className="grid size-6 place-items-center bg-sidebar-primary font-heading text-xs font-bold text-sidebar-primary-foreground"
      >
        I
      </span>
      <span className="font-heading text-sm font-semibold tracking-wide">Ink</span>
    </div>

    <div className="flex flex-col gap-1">
      <p className="px-2 text-xs font-medium text-muted-foreground">Notes</p>
      <span
        aria-current="page"
        className="flex items-center gap-2 bg-sidebar-accent px-2 py-1.5 text-sm font-medium text-sidebar-accent-foreground"
      >
        <HugeiconsIcon className="size-4" icon={File01Icon} />
        Note
      </span>
    </div>

    <div className="mt-auto border-t border-sidebar-border pt-3">
      <Link className={buttonVariants({ className: 'w-full justify-start', variant: 'ghost' })} href="/payload">
        <HugeiconsIcon icon={Settings01Icon} />
        Admin panel
      </Link>
    </div>
  </nav>
)

export default function HomePage() {
  return (
    <Workspace sidebar={<Sidebar />} title="Note">
      <article aria-label="Note" className="mx-auto max-w-3xl px-5 pt-10 pb-16 md:px-14 md:pt-18 md:pb-24">
        <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">Note</h1>
      </article>
    </Workspace>
  )
}
