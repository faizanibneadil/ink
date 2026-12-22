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
import { cn } from '@ink/ui/lib/utils'
import type { SiteImage } from '@/utilities/getSiteSettings'
import {
  listGuestNotes,
  listGuestNotesOnServer,
  type SavedNote,
  subscribeToGuestNotes,
  updateGuestNote,
} from '@ink/editor'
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
 * @ink/editor (guest-notes.ts) instead.
 */
const NOTE_SAVED_EVENT = 'ink-note-saved'

type NoteSavedDetail = { id: number; slug: string; title: string }

/** Tells the sidebar's list about a saved note of a logged-in user (a guest's is updated by useNoteAutosave). */
export const announceSavedNote = ({ guest, id, slug, title }: SavedNote) => {
  if (guest || !slug) return
  window.dispatchEvent(
    new CustomEvent<NoteSavedDetail>(NOTE_SAVED_EVENT, { detail: { id, slug, title } }),
  )
}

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

/*
 * The logged-in user's notes, kept for the whole visit outside the sidebar: the sidebar is mounted again each time it
 * opens (docked or floating on hover), and asking the server on every opening cost a request each time and made the
 * list flash. They are loaded once per user; after that the list changes only with the visitor's own changes:
 * a note created or saved (NOTE_SAVED_EVENT) updates it in place, and `refreshMyNotes()` loads it again (for changes
 * the page can't describe, such as a delete).
 */
/** `failed`: the list couldn't be loaded; shown as empty, and the next opening of the sidebar tries again. */
type MyNotes = { failed?: boolean; notes: NoteListItem[]; userId: number }
let myNotes: MyNotes | null = null
/** The user whose notes are being loaded, so a second mount doesn't ask again. */
let loadingFor: number | null = null
const myNotesListeners = new Set<() => void>()
const emitMyNotes = () => myNotesListeners.forEach((listener) => listener())
const subscribeToMyNotes = (onChange: () => void) => {
  myNotesListeners.add(onChange)
  return () => myNotesListeners.delete(onChange)
}
const getMyNotes = () => myNotes

/** Loads `userId`'s notes, unless they are loaded (or loading) already; `force` loads them again. */
const loadMyNotes = (userId: number, { force = false } = {}) => {
  if (loadingFor === userId || (!force && myNotes?.userId === userId && !myNotes.failed)) return
  loadingFor = userId
  listMyNotes(userId).then(
    (notes) => {
      if (loadingFor !== userId) return
      loadingFor = null
      myNotes = { notes, userId }
      emitMyNotes()
    },
    () => {
      if (loadingFor !== userId) return
      loadingFor = null
      // A list loaded before stays; otherwise it shows as empty until a later try
      if (myNotes?.userId !== userId) {
        myNotes = { failed: true, notes: [], userId }
        emitMyNotes()
      }
    },
  )
}

/** Loads the logged-in user's notes again from the server (e.g. after a note was deleted). */
export const refreshMyNotes = () => {
  if (myNotes) loadMyNotes(myNotes.userId, { force: true })
}

// A saved note moves to the top with its new title; a note not listed yet (just created) is added. No request
if (typeof window !== 'undefined') {
  window.addEventListener(NOTE_SAVED_EVENT, (event) => {
    if (!myNotes) return
    const { id, slug, title } = (event as CustomEvent<NoteSavedDetail>).detail
    myNotes = {
      ...myNotes,
      notes: [{ id, slug, title }, ...myNotes.notes.filter((note) => note.id !== id)],
    }
    emitMyNotes()
  })
}

/**
 * The visitor's notes, as the sidebar lists them: a guest's from this browser's storage (newest first), a logged-in user's own notes
 * from the API (last changed first, loaded once: see `myNotes`). `null` while they are loading.
 */
export const useNoteList = (): NoteListItem[] | null => {
  const { loading, user } = useSession()
  const guestNotes = useSyncExternalStore(
    subscribeToGuestNotes,
    listGuestNotes,
    listGuestNotesOnServer,
  )
  const mine = useSyncExternalStore(subscribeToMyNotes, getMyNotes, () => null)

  useEffect(() => {
    if (user) loadMyNotes(user.id)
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
  return mine?.userId === user.id ? mine.notes : null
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
      announceSavedNote({ guest: !user, id, slug, title: NOTE_UNTITLED })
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
