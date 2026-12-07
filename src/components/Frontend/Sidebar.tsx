'use client'
import { type MouseEvent, useState } from 'react'

import {
  ArrowDown01Icon,
  Folder01Icon,
  MoreHorizontalIcon,
  PencilEdit02Icon,
  Search01Icon,
  Settings01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import Link from 'next/link'

import { cn } from '@/lib/utils'
import type { SiteImage } from '@/utilities/getSiteSettings'

export type Brand = { icon: SiteImage | null; logo: SiteImage | null; name: string }

/* Placeholders until these features exist: the links go nowhere (`#`) and a click does nothing */
const MENU: { icon: typeof Folder01Icon; label: string }[] = [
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
  'flex h-8 items-center gap-2.5 px-2 text-sm text-sidebar-foreground/85 outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-1 focus-visible:ring-sidebar-ring [&_svg]:size-4 [&_svg]:shrink-0'

/**
 * The brand, from the Settings global: the site logo if one is set, otherwise the site icon with the site name,
 * otherwise only the name. The images keep the height of a 24px mark.
 */
export const BrandMark = ({ brand }: { brand: Brand }) => (
  <div className="flex h-6 min-w-0 items-center gap-2">
    {brand.logo ? (
      // eslint-disable-next-line @next/next/no-img-element -- an uploaded file of any size; next/image needs its size
      <img alt={brand.logo.alt || brand.name} className="h-6 w-auto max-w-40 object-contain" src={brand.logo.url} />
    ) : (
      <>
        {brand.icon && (
          // eslint-disable-next-line @next/next/no-img-element -- as above
          <img alt="" className="size-6 object-contain" src={brand.icon.url} />
        )}
        <span className="truncate font-heading text-base font-semibold tracking-wide">{brand.name}</span>
      </>
    )}
  </div>
)

/** The sidebar under its top bar: the main menu, the user's notes, and the admin link at the bottom. */
export const Sidebar = () => {
  const [notesOpen, setNotesOpen] = useState(true)

  return (
    <nav aria-label="Sidebar" className="flex h-full flex-col">
      <ul className="flex flex-col gap-0.5 px-2 pt-1 pb-3">
        {MENU.map(({ icon, label }) => (
          <li key={label}>
            <a className={itemClass} href="#" onClick={ignoreClick}>
              <HugeiconsIcon icon={icon} strokeWidth={1.75} />
              {label}
            </a>
          </li>
        ))}
      </ul>

      <div className="flex min-h-0 flex-1 flex-col">
        <button
          aria-controls="sidebar-notes"
          aria-expanded={notesOpen}
          className="group/notes mx-2 flex h-7 items-center gap-1 px-2 text-xs font-medium text-muted-foreground outline-none hover:text-sidebar-foreground focus-visible:ring-1 focus-visible:ring-sidebar-ring"
          onClick={() => setNotesOpen((open) => !open)}
          type="button"
        >
          Notes
          <HugeiconsIcon
            className={cn('size-3 transition-transform', !notesOpen && '-rotate-90')}
            icon={ArrowDown01Icon}
          />
        </button>
        {notesOpen && (
          <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-3" id="sidebar-notes">
            {DUMMY_NOTES.map((title) => (
              <li className="group/note relative" key={title}>
                <a className={cn(itemClass, 'pr-8')} href="#" onClick={ignoreClick}>
                  <span className="truncate">{title}</span>
                </a>
                {/* Placeholder: the note's menu will open from here; shown on hover / focus, like the item's actions */}
                <button
                  aria-label={`More options for ${title}`}
                  className="absolute top-1/2 right-1 grid size-6 -translate-y-1/2 place-items-center text-muted-foreground opacity-0 outline-none group-hover/note:opacity-100 hover:text-sidebar-foreground focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-sidebar-ring"
                  onClick={ignoreClick}
                  type="button"
                >
                  <HugeiconsIcon className="size-4" icon={MoreHorizontalIcon} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-sidebar-border p-2">
        <Link className={itemClass} href="/payload">
          <HugeiconsIcon icon={Settings01Icon} strokeWidth={1.75} />
          Admin panel
        </Link>
      </div>
    </nav>
  )
}
