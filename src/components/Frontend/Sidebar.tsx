'use client'
import { type MouseEvent, useEffect, useMemo, useState, useSyncExternalStore } from 'react'

import {
  CaretDownIcon,
  NotePencilIcon,
  FolderIcon,
  DotsThreeIcon,
  type Icon,
  MagnifyingGlassIcon,
  GearSixIcon,
} from '@phosphor-icons/react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'

import { useSession } from '@/components/Frontend/SessionProvider'
import { NOTE_UNTITLED } from '@/constants'
import { cn } from '@/lib/utils'
import type { SiteImage } from '@/utilities/getSiteSettings'
import {
  listGuestNotes,
  listGuestNotesOnServer,
  subscribeToGuestNotes,
  updateGuestNote,
} from '@/utilities/guest-notes'
import { createNote, getNote, listMyNotes, type NoteListItem } from '@/utilities/notes-api'

export type Brand = { icon: SiteImage | null; logo: SiteImage | null; name: string }

/* Placeholders until these features exist: the links go nowhere (`#`) and a click does nothing */
const MENU: { icon: Icon; label: string }[] = [
  { icon: MagnifyingGlassIcon, label: 'Search' },
  { icon: FolderIcon, label: 'Folders' },
]

/**
 * Fired on `window` when the note page saves a logged-in user's note, with `{ id, slug, title }` as `detail`, so the
 * sidebar's list shows the new title (and order) without asking the server again. Guest notes update through
 * src/utilities/guest-notes.ts instead.
 */
export const NOTE_SAVED_EVENT = 'ink-note-saved'

export type NoteSavedDetail = { id: number; slug: string; title: string }

const ignoreClick = (event: MouseEvent) => event.preventDefault()

const itemClass =
  'flex h-8 items-center gap-2.5 rounded-md px-2 text-sm text-sidebar-foreground/85 outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-1 focus-visible:ring-sidebar-ring [&_svg]:size-4 [&_svg]:shrink-0'

/**
 * The brand, from the Settings global: the site logo if one is set, otherwise the site icon with the site name,
 * otherwise only the name. The images keep the height of a 24px mark.
 */
export const BrandMark = ({ brand }: { brand: Brand }) => (
  <div className="flex h-6 min-w-0 items-center gap-2">
    {brand.logo ? (
      // eslint-disable-next-line @next/next/no-img-element -- an uploaded file of any size; next/image needs its size
      <img
        alt={brand.logo.alt || brand.name}
        className="h-6 w-auto max-w-40 object-contain"
        src={brand.logo.url}
      />
    ) : (
      <>
        {brand.icon && (
          // eslint-disable-next-line @next/next/no-img-element -- as above
          <img alt="" className="size-6 object-contain" src={brand.icon.url} />
        )}
        <span className="truncate font-heading text-base font-semibold tracking-wide">
          {brand.name}
        </span>
      </>
    )}
  </div>
)

/**
 * The notes listed in the sidebar: a guest's from this browser's storage (newest first), a logged-in user's own notes
 * from the API (last changed first). `null` while they are loading.
 */
const useNoteList = (): NoteListItem[] | null => {
  const { loading, user } = useSession()
  const guestNotes = useSyncExternalStore(
    subscribeToGuestNotes,
    listGuestNotes,
    listGuestNotesOnServer,
  )
  const [myNotes, setMyNotes] = useState<{ notes: NoteListItem[]; userId: number } | null>(null)

  useEffect(() => {
    if (!user) return
    let cancelled = false
    listMyNotes(user.id)
      .then((notes) => !cancelled && setMyNotes({ notes, userId: user.id }))
      .catch(() => !cancelled && setMyNotes({ notes: [], userId: user.id }))
    // A saved note moves to the top with its new title; a note not listed yet (just created) is added
    const onSaved = (event: Event) => {
      const { id, slug, title } = (event as CustomEvent<NoteSavedDetail>).detail
      setMyNotes(
        (current) =>
          current && {
            ...current,
            notes: [{ id, slug, title }, ...current.notes.filter((note) => note.id !== id)],
          },
      )
    }
    window.addEventListener(NOTE_SAVED_EVENT, onSaved)
    return () => {
      cancelled = true
      window.removeEventListener(NOTE_SAVED_EVENT, onSaved)
    }
  }, [user])

  // Guest notes stored before notes had slugs: look each one's slug up once, with its secret
  useEffect(() => {
    for (const { id } of guestNotes.filter((note) => note.slug === undefined)) {
      getNote(id)
        .then((note) => note && updateGuestNote(id, { slug: note.slug }))
        .catch(() => {})
    }
  }, [guestNotes])

  const guestList = useMemo(
    () =>
      [...guestNotes]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(({ id, slug, title }) => ({ id, slug: slug ?? '', title })),
    [guestNotes],
  )

  if (loading) return null
  if (!user) return guestList
  return myNotes?.userId === user.id ? myNotes.notes : null
}

/** The sidebar under its top bar: the main menu, the visitor's notes, and the admin link at the bottom. */
export const Sidebar = () => {
  const [notesOpen, setNotesOpen] = useState(true)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState(false)
  const { loading, user } = useSession()
  const notes = useNoteList()
  const pathname = usePathname()
  const router = useRouter()

  // "New": a guest's note is stored in this browser (createNote), a user's belongs to them; then it opens
  const onNew = async () => {
    if (creating || loading) return
    setCreating(true)
    setCreateError(false)
    try {
      const { id, slug } = await createNote()
      if (user) {
        window.dispatchEvent(
          new CustomEvent<NoteSavedDetail>(NOTE_SAVED_EVENT, {
            detail: { id, slug, title: NOTE_UNTITLED },
          }),
        )
      }
      router.push(`/${slug}`)
    } catch {
      setCreateError(true)
    } finally {
      setCreating(false)
    }
  }

  return (
    <nav aria-label="Sidebar" className="flex h-full flex-col">
      <ul className="flex flex-col gap-0.5 px-2 pt-1 pb-3">
        <li>
          <button
            aria-busy={creating}
            className={cn(itemClass, 'w-full text-left disabled:opacity-60')}
            data-closes-sidebar
            disabled={creating || loading}
            onClick={onNew}
            type="button"
          >
            <NotePencilIcon />
            New
          </button>
          {createError && (
            <p className="px-2 pt-1 text-xs text-destructive" role="alert">
              Couldn&apos;t create a note. Try again.
            </p>
          )}
        </li>
        {MENU.map(({ icon: Icon, label }) => (
          <li key={label}>
            <a className={itemClass} href="#" onClick={ignoreClick}>
              <Icon />
              {label}
            </a>
          </li>
        ))}
      </ul>

      <div className="flex min-h-0 flex-1 flex-col">
        <button
          aria-controls="sidebar-notes"
          aria-expanded={notesOpen}
          className="group/notes mx-2 flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground outline-none hover:text-sidebar-foreground focus-visible:ring-1 focus-visible:ring-sidebar-ring"
          onClick={() => setNotesOpen((open) => !open)}
          type="button"
        >
          Notes
          <CaretDownIcon
            className={cn('size-3.5 transition-transform', !notesOpen && '-rotate-90')}
          />
        </button>
        {notesOpen && (
          <ul
            aria-busy={notes === null}
            className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-3"
            id="sidebar-notes"
          >
            {notes?.length === 0 && (
              <li className="px-2 py-1.5 text-sm text-muted-foreground">No notes yet</li>
            )}
            {notes?.map(({ id, slug, title }) => {
              const href = `/${slug}`
              const current = pathname === href
              return (
                <li className="group/note relative" key={id}>
                  <Link
                    aria-current={current ? 'page' : undefined}
                    className={cn(
                      itemClass,
                      'pr-8',
                      current && 'bg-sidebar-accent text-sidebar-accent-foreground',
                    )}
                    href={href}
                  >
                    <span className="truncate">{title}</span>
                  </Link>
                  {/* Placeholder: the note's menu will open from here; shown on hover / focus, like the item's actions */}
                  <button
                    aria-label={`More options for ${title}`}
                    className="absolute top-1/2 right-1 grid size-6 rounded-md -translate-y-1/2 place-items-center text-muted-foreground opacity-0 outline-none group-hover/note:opacity-100 hover:text-sidebar-foreground focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-sidebar-ring"
                    onClick={ignoreClick}
                    type="button"
                  >
                    <DotsThreeIcon className="size-4" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-sidebar-border p-2">
        <Link className={itemClass} href="/payload">
          <GearSixIcon />
          Admin panel
        </Link>
      </div>
    </nav>
  )
}
