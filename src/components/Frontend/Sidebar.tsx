'use client'
import type { MouseEvent } from 'react'

import {
  File01Icon,
  Folder01Icon,
  PencilEdit02Icon,
  Search01Icon,
  Settings01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import type { SiteImage } from '@/utilities/getSiteSettings'

export type Brand = { icon: SiteImage | null; logo: SiteImage | null; name: string }

/* Placeholders until these features exist: the links go nowhere (`#`) and a click does nothing */
const MENU: { icon: typeof File01Icon; label: string }[] = [
  { icon: PencilEdit02Icon, label: 'New' },
  { icon: Search01Icon, label: 'Search' },
  { icon: Folder01Icon, label: 'Folders' },
]

const DUMMY_NOTES = [
  'Getting started',
  'Weekly planning',
  'Reading list',
  'Product ideas',
  'Meeting notes: design review',
  'Travel checklist',
  'Recipes',
  'Journal',
]

const ignoreClick = (event: MouseEvent) => event.preventDefault()

const itemClass =
  'flex items-center gap-2 px-2 py-1.5 text-sm text-sidebar-foreground/80 outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-1 focus-visible:ring-sidebar-ring [&_svg]:size-4 [&_svg]:shrink-0'

/**
 * The brand, from the Settings global: the site logo if one is set, otherwise the site icon with the site name,
 * otherwise only the name. The images keep the height of a 24px mark.
 */
const BrandMark = ({ brand }: { brand: Brand }) => (
  <div className="flex h-6 items-center gap-2 px-1">
    {brand.logo ? (
      // eslint-disable-next-line @next/next/no-img-element -- an uploaded file of any size; next/image needs its size
      <img alt={brand.logo.alt || brand.name} className="h-6 w-auto max-w-40 object-contain" src={brand.logo.url} />
    ) : (
      <>
        {brand.icon && (
          // eslint-disable-next-line @next/next/no-img-element -- as above
          <img alt="" className="size-6 object-contain" src={brand.icon.url} />
        )}
        <span className="font-heading text-sm font-semibold tracking-wide">{brand.name}</span>
      </>
    )}
  </div>
)

/** The sidebar's content: the brand and the main menu on top, the user's notes below, the admin link at the bottom. */
export const Sidebar = ({ brand }: { brand: Brand }) => (
  // min-w keeps the content's width while the panel closes, instead of squeezing the text
  <nav aria-label="Sidebar" className="flex h-full min-w-[200px] flex-col">
    <div className="flex flex-col gap-3 p-3 pb-2">
      <BrandMark brand={brand} />
      <ul className="flex flex-col gap-0.5">
        {MENU.map(({ icon, label }) => (
          <li key={label}>
            <a className={itemClass} href="#" onClick={ignoreClick}>
              <HugeiconsIcon icon={icon} />
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>

    <div className="flex min-h-0 flex-1 flex-col gap-1 border-t border-sidebar-border px-3 pt-3">
      <p className="px-2 text-xs font-medium text-muted-foreground">Notes</p>
      <ul className="-mx-3 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3 pb-3">
        {DUMMY_NOTES.map((title) => (
          <li key={title}>
            <a className={itemClass} href="#" onClick={ignoreClick}>
              <HugeiconsIcon icon={File01Icon} />
              <span className="truncate">{title}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>

    <div className="border-t border-sidebar-border p-3">
      <Link className={buttonVariants({ className: 'w-full justify-start', variant: 'ghost' })} href="/payload">
        <HugeiconsIcon icon={Settings01Icon} />
        Admin panel
      </Link>
    </div>
  </nav>
)
