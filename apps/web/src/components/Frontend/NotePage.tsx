'use client'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

import {
  type NoteBlock,
  NoteEditor,
  noteTitleFrom,
  type NoteWidth,
  useNoteAutosave,
} from '@ink/editor'

import { useSession } from '@/components/Frontend/SessionProvider'
import { announceSavedNote } from '@/components/Frontend/Sidebar'
import { WorkspaceTopBar } from '@/components/Frontend/Workspace'
import { Button } from '@ink/ui/components/button'
import { NOTE_TOOLBAR_SLOT_ID, NOTE_UNTITLED, NOTE_WIDTH_STORAGE_KEY } from '@/constants'
import { getNoteBySlug, ink, type LoadedNote, noteAccess } from '@/utilities/notes-api'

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
        setState({ ...noteAccess(note, user), kind: 'ready', note })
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
 * a refresh or a copied link opens the note. Only while the address is still this note's: a save that ends after the
 * visitor moved to another page leaves that page's address alone.
 */
const showSlugIn = (slugRef: { current: string }, slug: string) => {
  if (slugRef.current !== slug && window.location.pathname === `/${slugRef.current}`) {
    window.history.replaceState(null, '', `/${slug}`)
  }
  slugRef.current = slug
}

/**
 * A note in the editor, saved automatically: about a second after the last change (useNoteAutosave), one request at a time (a change
 * made while a save runs is sent when it ends), and once more when the tab is closed or hidden. A failed save keeps the
 * text and shows "Couldn't save" with Retry; the next change tries again too.
 *
 * The URL is the note's slug, `/<slug>`, which the server makes from the title: it changes in place (without reloading
 * the editor, so typing goes on) whenever a save gives the note a new slug.
 */
const NoteDocument = ({
  editable,
  guest: guestAtStart,
  note,
}: {
  editable: boolean
  guest: boolean
  note: LoadedNote
}) => {
  const [title, setTitle] = useState(note.title || NOTE_UNTITLED)
  // The slug in the address bar
  const slugRef = useRef(note.slug)

  const {
    guest,
    noteId,
    onChange: save,
    retry,
    status,
  } = useNoteAutosave({
    client: ink,
    guest: guestAtStart,
    note: { id: note.id, slug: note.slug },
    onSaved: (saved) => {
      if (saved.slug) showSlugIn(slugRef, saved.slug)
      announceSavedNote(saved)
    },
  })

  const onChange = useCallback(
    (document: unknown[]) => {
      setTitle(noteTitleFrom(document))
      save(document)
    },
    [save],
  )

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
          toolbarSlotId={NOTE_TOOLBAR_SLOT_ID}
          width={width}
          initialContent={Array.isArray(note.content) ? (note.content as NoteBlock[]) : null}
          onChange={editable ? onChange : undefined}
        />
      </article>
    </>
  )
}
