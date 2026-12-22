'use client'
import {
  createContext,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { type NoteBlock, NoteEditor, noteTitleFrom, useNoteAutosave } from '@ink/editor'
import { cn } from '@ink/ui/lib/utils'

import { GoogleSignIn } from '@/components/Frontend/GoogleSignIn'
import { useSession } from '@/components/Frontend/SessionProvider'
import { announceSavedNote, useNoteList } from '@/components/Frontend/Sidebar'
import { SAVE_STATUS_TEXT } from '@/components/Frontend/Workspace'
import { LANDING_NOTE_STORAGE_KEY, NOTE_TOOLBAR_SLOT_ID, NOTE_UNTITLED } from '@/constants'
import { getNote, ink, type LoadedNote, logout, noteAccess } from '@/utilities/notes-api'

import { focusRing, quietButton, signInButton } from './styles'

/** Where on the page the note can open. */
type Place = 'cta' | 'hero'

/** A new note: an empty title, and the cursor in it. */
const NEW_NOTE: NoteBlock[] = [{ props: { level: 1 }, type: 'heading' }, { type: 'paragraph' }]

const startContent = (note: LoadedNote | null) =>
  Array.isArray(note?.content) && note.content.length ? (note.content as NoteBlock[]) : NEW_NOTE

/** The note written on this page, for this tab only: a refresh or the way back from Google opens it again. */
const keptNoteId = () => {
  try {
    return Number(sessionStorage.getItem(LANDING_NOTE_STORAGE_KEY)) || null
  } catch {
    return null
  }
}
const keepNoteId = (id: number) => {
  try {
    sessionStorage.setItem(LANDING_NOTE_STORAGE_KEY, String(id))
  } catch {
    // Storage refused (private mode): the note is still in the visitor's list ("Your notes")
  }
}

type LandingNoteValue = {
  close: () => void
  editorProps: {
    autoFocus: boolean
    initialContent: NoteBlock[]
    onChange: (document: unknown[]) => void
  }
  /** The note is one of this browser's guest notes. */
  guest: boolean
  /** The place the note is open at. */
  open: Place | null
  /** Before leaving for the note's own page: saves the last change. */
  openNotes: (event: MouseEvent) => void
  retry: () => void
  /** The note exists: its first change created it. */
  started: boolean
  status: ReturnType<typeof useNoteAutosave>['status']
  take: (place: Place) => void
  title: string
}

const LandingNoteContext = createContext<LandingNoteValue | null>(null)
const useLandingNote = () => useContext(LandingNoteContext)!

/**
 * The landing page's note, around the whole page: "Take a note" opens it in place, in the hero or the closing section
 * (NotePlace), and the address stays `/`. Nothing is stored until the first change, which creates the note, a guest's
 * in this browser or a logged-in user's in their account; it is then saved as on the note page (useNoteAutosave).
 */
export const LandingNote = ({ children }: { children: ReactNode }) => {
  const { loading, user } = useSession()
  const [kept, setKept] = useState<LoadedNote | null>(null)
  // The visitor opened a new note before the kept one had loaded: leave theirs alone
  const taken = useRef(false)
  const onTake = useCallback(() => {
    taken.current = true
  }, [])

  useEffect(() => {
    // After the session: it claims this browser's guest notes after a login first
    const id = loading ? null : keptNoteId()
    if (id === null) return
    let cancelled = false
    getNote(id).then(
      (note) => {
        if (!cancelled && !taken.current && note && noteAccess(note, user).editable) setKept(note)
      },
      () => {}, // Not loaded: it is still in the visitor's list ("Your notes")
    )
    return () => {
      cancelled = true
    }
  }, [loading, user])

  return (
    <OpenNote
      guest={kept !== null && noteAccess(kept, user).guest}
      key={kept?.id ?? 'new'}
      note={kept}
      onTake={onTake}
    >
      {children}
    </OpenNote>
  )
}

const OpenNote = ({
  children,
  guest: guestAtStart,
  note,
  onTake,
}: {
  children: ReactNode
  guest: boolean
  note: LoadedNote | null
  onTake: () => void
}) => {
  const router = useRouter()
  const [title, setTitle] = useState(note?.title || NOTE_UNTITLED)
  // The document to open the editor with: it is unmounted by Close, and moves between the page's two places
  const latest = useRef(startContent(note))
  const slug = useRef(note?.slug ?? null)
  const [open, setOpen] = useState<{ content: NoteBlock[]; focus: boolean; place: Place } | null>(
    () => note && { content: startContent(note), focus: false, place: 'hero' },
  )

  const {
    flush,
    guest,
    noteId,
    onChange: save,
    retry,
    status,
  } = useNoteAutosave({
    client: ink,
    guest: guestAtStart,
    note: note && { id: note.id, slug: note.slug },
    onCreated: (created) => {
      slug.current = created.slug
      keepNoteId(created.id)
    },
    onSaved: (saved) => {
      slug.current = saved.slug
      announceSavedNote(saved)
    },
  })

  const onChange = useCallback(
    (document: unknown[]) => {
      latest.current = document as NoteBlock[]
      setTitle(noteTitleFrom(document))
      save(document)
    },
    [save],
  )

  const take = (place: Place) => {
    onTake()
    setOpen({ content: latest.current, focus: true, place })
  }

  const openNotes = async (event: MouseEvent) => {
    // A new tab or window, or no note here: the link as it is
    if (noteId === null || event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    // A failed save keeps the visitor here, with the text and Retry
    if (await flush()) router.push(`/${slug.current}`)
  }

  return (
    <LandingNoteContext
      value={{
        close: () => setOpen(null),
        editorProps: {
          autoFocus: open?.focus ?? false,
          initialContent: open?.content ?? [],
          onChange,
        },
        guest,
        open: open?.place ?? null,
        openNotes,
        retry,
        started: noteId !== null,
        status,
        take,
        title,
      }}
    >
      {children}
    </LandingNoteContext>
  )
}

/** Opens the note at `place`: the page's main action. */
export const TakeNoteButton = ({ className, place }: { className: string; place: Place }) => {
  const { started, take } = useLandingNote()
  return (
    <button
      className={cn(
        'min-h-14 cursor-pointer rounded-xl px-[30px] font-semibold transition-[filter] hover:brightness-95',
        focusRing,
        className,
      )}
      onClick={() => take(place)}
      type="button"
    >
      {started ? 'Continue your note' : 'Take a note'}
    </button>
  )
}

/** The note while it is open at `place`, otherwise `children`. */
export const NotePlace = ({
  children,
  className,
  place,
}: {
  children: ReactNode
  className?: string
  place: Place
}) => (useLandingNote().open === place ? <NotePanel className={className} /> : children)

const NotePanel = ({ className }: { className?: string }) => {
  const { close, editorProps, guest, retry, started, status, title } = useLandingNote()
  const panel = useRef<HTMLElement>(null)
  // Opened by its button, the note may be mostly below the window's edge; restored after a refresh, the page stays put
  const { autoFocus } = editorProps
  useEffect(() => {
    if (autoFocus) panel.current?.scrollIntoView({ block: 'nearest' })
  }, [autoFocus])
  return (
    <section
      aria-label="Your note"
      className={cn(
        'flex h-[560px] flex-col overflow-hidden bg-background text-left text-foreground',
        className,
      )}
      ref={panel}
    >
      <div className="flex min-h-[60px] shrink-0 items-center gap-3 border-b border-border py-[7px] pr-2.5 pl-5">
        <span className="truncate">{title}</span>
        <span aria-live="polite" className="shrink-0 text-muted-foreground" role="status">
          {status && SAVE_STATUS_TEXT[status]}
        </span>
        {status === 'error' && (
          <button className={cn(quietButton, 'underline')} onClick={retry} type="button">
            Retry
          </button>
        )}
        <button className={cn(quietButton, 'ml-auto hover:bg-muted')} onClick={close} type="button">
          Close
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <div className="h-full overflow-y-auto">
          {/* The bottom padding leaves room for the floating note toolbar over the end of the note */}
          <div className="mx-auto max-w-3xl pt-[clamp(24px,3.4vw,48px)] pb-20">
            <NoteEditor {...editorProps} toolbarSlotId={NOTE_TOOLBAR_SLOT_ID} />
          </div>
        </div>
        <div
          className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center px-4"
          id={NOTE_TOOLBAR_SLOT_ID}
        />
      </div>
      <div className="flex min-h-[68px] shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-border px-5 py-[11px]">
        <span className="min-w-0 flex-[1_1_200px]">
          {!started
            ? 'Nothing is saved until you type.'
            : guest
              ? 'This note is saved in this browser. Sign in to keep it in your account.'
              : 'This note is in your account.'}
        </span>
        {started && guest && <SignIn />}
      </div>
    </section>
  )
}

const GoogleEnabledContext = createContext(false)
/** Whether Google sign-in is set up; without it, "Sign in" goes to the login page. */
export const GoogleEnabled = GoogleEnabledContext.Provider

/** `compact`: only "Sign in" on a phone, so the header's first row fits the visitor's notes too. */
const SignIn = ({ compact = false }: { compact?: boolean }) =>
  useContext(GoogleEnabledContext) ? (
    <GoogleSignIn className={signInButton} next="/">
      <span>
        Sign in<span className={cn(compact && 'max-sm:hidden')}> with Google</span>
      </span>
    </GoogleSignIn>
  ) : (
    <Link className={signInButton} href="/login">
      Sign in
    </Link>
  )

/** The header's right side: the way to the visitor's notes once they have some, then signing in or out. */
export const LandingAccount = () => {
  const { loading, user } = useSession()
  const { openNotes } = useLandingNote()
  const newest = useNoteList()?.[0]
  const [loggingOut, setLoggingOut] = useState(false)

  if (loading) return <span aria-hidden="true" className="min-h-11" />
  return (
    <div className="flex min-w-0 items-center gap-1">
      {newest && (
        <Link
          className={cn(quietButton, 'hover:underline')}
          href={`/${newest.slug}`}
          onClick={openNotes}
        >
          Your notes
        </Link>
      )}
      {user ? (
        <>
          <span className="max-w-24 truncate sm:max-w-40" title={user.username}>
            {user.username}
          </span>
          <button
            className={cn(quietButton, 'hover:underline')}
            disabled={loggingOut}
            onClick={async () => {
              setLoggingOut(true)
              await logout().catch(() => {})
              window.location.reload()
            }}
            type="button"
          >
            Log out
          </button>
        </>
      ) : (
        <SignIn compact />
      )}
    </div>
  )
}
