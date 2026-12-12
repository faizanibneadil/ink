'use client'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { NoteEditor } from '@/components/Frontend/NoteEditor'
import { useSession } from '@/components/Frontend/SessionProvider'
import { NOTE_SAVED_EVENT, type NoteSavedDetail } from '@/components/Frontend/Sidebar'
import { type SaveStatus, WorkspaceTopBar } from '@/components/Frontend/Workspace'
import { Button } from '@ink/ui/components/button'
import { NOTE_UNTITLED, NOTE_WIDTH_STORAGE_KEY } from '@/constants'
import { getGuestNote, updateGuestNote } from '@/utilities/guest-notes'
import {
  createNote,
  fitsKeepalive,
  getNoteBySlug,
  type LoadedNote,
  saveNote,
} from '@/utilities/notes-api'
import { noteTitleFrom } from '@/utilities/note-title'

import { DUMMY_CONTENT, DUMMY_TITLE } from './dummy-content'
import type { NoteBlock } from './Editor'
import type { NoteWidth } from './NoteToolbar'

/** How long after the last change a note is saved (ms). */
const SAVE_DELAY = 1000

// The bottom padding leaves room for the floating note toolbar over the end of the note
const articleClass = 'mx-auto px-2 pt-10 pb-24 md:px-6 md:pt-16 md:pb-32'

/** The article's widths: the site's usual column, or the wide page picked in the note toolbar. */
const ARTICLE_WIDTH: Record<NoteWidth, string> = { default: 'max-w-3xl', wide: 'max-w-6xl' }

/*
 * The note width the visitor picked (note toolbar), kept in this browser for every note. Other tabs follow it through
 * the `storage` event.
 */
const widthListeners = new Set<() => void>()
const subscribeToWidth = (onChange: () => void) => {
  widthListeners.add(onChange)
  window.addEventListener('storage', onChange)
  return () => {
    widthListeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}
const readWidth = (): NoteWidth => {
  try {
    return localStorage.getItem(NOTE_WIDTH_STORAGE_KEY) === 'wide' ? 'wide' : 'default'
  } catch {
    return 'default'
  }
}
const setNoteWidth = (width: NoteWidth) => {
  try {
    localStorage.setItem(NOTE_WIDTH_STORAGE_KEY, width)
  } catch {
    // Storage refused (private mode, full): the width still changes until the page is left
    fallbackWidth = width
  }
  widthListeners.forEach((listener) => listener())
}
let fallbackWidth: NoteWidth | null = null
const useNoteWidth = () =>
  useSyncExternalStore(
    subscribeToWidth,
    () => fallbackWidth ?? readWidth(),
    () => 'default' as NoteWidth,
  )

type State =
  | { kind: 'error' }
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { editable: boolean; guest: boolean; kind: 'ready'; note: LoadedNote }

/**
 * The note at `/<slug>`, loaded in the browser: with its secret when it is one of this browser's guest notes
 * (src/utilities/notes-api.ts adds the header), with the login cookie otherwise. `slug` is `null` for a path that
 * cannot be a slug. Editable for the holder of a guest note's secret, the note's owner and admins; read-only for
 * everyone else.
 */
export const NotePage = ({ slug }: { slug: string | null }) => {
  const { loading, user } = useSession()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Wait for the session: it tells who may edit, and claims this browser's guest notes after a login first
    if (loading || slug === null) return
    let cancelled = false
    const load = async () => {
      try {
        const note = await getNoteBySlug(slug)
        if (cancelled) return
        if (!note) {
          setState({ kind: 'missing' })
          return
        }
        const guest = Boolean(getGuestNote(note.id)) && note.owner === null
        const editable =
          guest || (user !== null && (user.role === 'admin' || note.owner === user.id))
        setState({ editable, guest, kind: 'ready', note })
      } catch {
        if (!cancelled) setState({ kind: 'error' })
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [attempt, loading, slug, user])

  if (slug === null || state.kind === 'missing') {
    return (
      <Message title="Not found">
        <p>This note doesn&apos;t exist or is private.</p>
      </Message>
    )
  }
  if (state.kind === 'error') {
    return (
      <Message title="">
        <p>Couldn&apos;t load this note.</p>
        <Button
          onClick={() => {
            setState({ kind: 'loading' })
            setAttempt((n) => n + 1)
          }}
          size="sm"
          variant="outline"
        >
          Try again
        </Button>
      </Message>
    )
  }
  if (state.kind === 'loading') {
    return (
      <>
        <WorkspaceTopBar title="" />
        <article
          aria-busy="true"
          aria-label="Loading the note"
          className={`${articleClass} ${ARTICLE_WIDTH.default}`}
        >
          <div className="min-h-80" />
        </article>
      </>
    )
  }
  return (
    <NoteDocument
      editable={state.editable}
      guest={state.guest}
      key={state.note.id}
      note={state.note}
    />
  )
}

/** A short message in place of the note, with the top bar's title. */
const Message = ({ children, title }: { children: React.ReactNode; title: string }) => (
  <>
    <WorkspaceTopBar title={title} />
    <div
      className="mx-auto flex max-w-3xl flex-col items-start gap-3 px-4 pt-16 text-sm text-muted-foreground md:px-8"
      role="status"
    >
      {children}
    </div>
  </>
)

/**
 * Shows `slug` as the address, `/<slug>`, in place (history.replaceState keeps the page and the editor as they are), so
 * a refresh or a copied link opens the note. Only while the address is still this note's (`/` for the home page's note
 * not created yet): a save that ends after the visitor moved to another page leaves that page's address alone.
 */
const showSlugIn = (slugRef: { current: string | null }, slug: string) => {
  const ours = slugRef.current === null ? '/' : `/${slugRef.current}`
  if (slugRef.current !== slug && window.location.pathname === ours) {
    window.history.replaceState(null, '', `/${slug}`)
  }
  slugRef.current = slug
}

/**
 * A note in the editor, saved automatically: about SAVE_DELAY after the last change, one request at a time (a change
 * made while a save runs is sent when it ends), and once more when the tab is closed or hidden. A failed save keeps the
 * text and shows "Couldn't save" with Retry; the next change tries again too.
 *
 * With `note` null it is the home page's "Getting started" note: nothing is stored until the first change, which
 * creates a note (a guest's in this browser, a logged-in user's in their account) holding the edited document.
 *
 * The URL is the note's slug, `/<slug>`, which the server makes from the title: it changes in place (without reloading
 * the editor, so typing goes on) when the note is created and whenever a save gives the note a new slug.
 */
export const NoteDocument = ({
  editable,
  guest: guestAtStart,
  note,
}: {
  editable: boolean
  guest: boolean
  note: LoadedNote | null
}) => {
  const [title, setTitle] = useState(note ? note.title || NOTE_UNTITLED : DUMMY_TITLE)
  const [status, setStatus] = useState<SaveStatus | null>(null)
  // The note's id and whether it is one of this browser's guest notes: unknown for the home page's note until created
  const [noteId, setNoteId] = useState<number | null>(note?.id ?? null)
  const [guest, setGuest] = useState(guestAtStart)
  const idRef = useRef<number | null>(note?.id ?? null)
  const guestRef = useRef(guestAtStart)
  const creating = useRef<Promise<number> | null>(null)
  // The slug in the address bar: `null` for the home page's note until it is created
  const slugRef = useRef<string | null>(note?.slug ?? null)
  const showSlug = useCallback((slug: string) => showSlugIn(slugRef, slug), [])
  // The newest document not sent yet; `null` when everything is saved or on its way
  const pending = useRef<unknown[] | null>(null)
  const saving = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  /** The note's id, creating the note first for the home page's note (once, however many changes ask). */
  const ensureId = useCallback(async (): Promise<number> => {
    if (idRef.current !== null) return idRef.current
    creating.current ??= createNote(
      pending.current ? noteTitleFrom(pending.current) : NOTE_UNTITLED,
    ).then(
      ({ id, slug }) => {
        idRef.current = id
        guestRef.current = Boolean(getGuestNote(id))
        setNoteId(id)
        setGuest(guestRef.current)
        showSlug(slug)
        return id
      },
      (error: unknown) => {
        creating.current = null
        throw error
      },
    )
    return creating.current
  }, [showSlug])

  const saved = useCallback(
    (id: number, savedTitle: string, savedSlug: string | null) => {
      const slug = savedSlug ?? slugRef.current
      if (slug) showSlug(slug)
      if (guestRef.current) updateGuestNote(id, { slug: slug ?? undefined, title: savedTitle })
      else if (slug) {
        window.dispatchEvent(
          new CustomEvent<NoteSavedDetail>(NOTE_SAVED_EVENT, {
            detail: { id, slug, title: savedTitle },
          }),
        )
      }
    },
    [showSlug],
  )

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    if (saving.current || !pending.current) return
    saving.current = true
    try {
      while (pending.current) {
        const content = pending.current
        pending.current = null
        const nextTitle = noteTitleFrom(content)
        setStatus('saving')
        let id: number
        let slug: string | null
        try {
          id = await ensureId()
          slug = await saveNote(id, { content, title: nextTitle })
        } catch {
          // Keep the text: the newest document is sent on Retry or with the next change
          pending.current ??= content
          setStatus('error')
          return
        }
        saved(id, nextTitle, slug)
      }
      setStatus('saved')
    } finally {
      saving.current = false
    }
  }, [ensureId, saved])

  const onChange = useCallback(
    (document: unknown[]) => {
      pending.current = document
      setTitle(noteTitleFrom(document))
      // The home page's note: create it now, not a second later, so a quick refresh finds it (the save still waits)
      if (idRef.current === null) ensureId().catch(() => {})
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), SAVE_DELAY)
    },
    [ensureId, flush],
  )

  // Closing or leaving the tab: send what is not saved yet, in a request that outlives the page. Browsers cap such
  // requests at 64 KB; a larger note relies on its last debounced save. A note not created yet cannot be sent this way
  useEffect(() => {
    const sendNow = () => {
      const content = pending.current
      const id = idRef.current
      if (!content || id === null) return
      const data = { content, title: noteTitleFrom(content) }
      if (!fitsKeepalive(data)) return
      pending.current = null
      clearTimeout(timer.current)
      saveNote(id, data, { keepalive: true }).then(
        (slug) => saved(id, data.title, slug),
        () => {
          pending.current ??= content
        },
      )
    }
    const onVisibility = () => document.visibilityState === 'hidden' && sendNow()
    window.addEventListener('pagehide', sendNow)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', sendNow)
      document.removeEventListener('visibilitychange', onVisibility)
      // Moving to another page of the site: save what is left
      sendNow()
      clearTimeout(timer.current)
    }
  }, [saved])

  const retry = useCallback(() => void flush(), [flush])
  const width = useNoteWidth()

  return (
    <>
      <WorkspaceTopBar
        guestNoteId={guest && noteId !== null ? noteId : undefined}
        onRetry={retry}
        saveStatus={editable ? status : null}
        title={title}
      />
      <article aria-label="Note" className={`${articleClass} ${ARTICLE_WIDTH[width]}`}>
        <NoteEditor
          editable={editable}
          onWidthChange={setNoteWidth}
          width={width}
          initialContent={
            note
              ? Array.isArray(note.content)
                ? (note.content as NoteBlock[])
                : null
              : DUMMY_CONTENT
          }
          onChange={editable ? onChange : undefined}
        />
      </article>
    </>
  )
}
