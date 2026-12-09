'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

import { NoteEditor } from '@/components/Frontend/NoteEditor'
import { useSession } from '@/components/Frontend/SessionProvider'
import { NOTE_SAVED_EVENT, type NoteSavedDetail } from '@/components/Frontend/Sidebar'
import { type SaveStatus, WorkspaceTopBar } from '@/components/Frontend/Workspace'
import { Button } from '@/components/ui/button'
import { NOTE_UNTITLED } from '@/constants'
import { getGuestNote, setGuestNoteTitle } from '@/utilities/guest-notes'
import { fitsKeepalive, getNote, type LoadedNote, saveNote } from '@/utilities/notes-api'
import { noteTitleFrom } from '@/utilities/note-title'

import type { NoteBlock } from './Editor'

/** How long after the last change a note is saved (ms). */
const SAVE_DELAY = 1000

const articleClass = 'mx-auto max-w-3xl px-2 pt-10 pb-16 md:px-6 md:pt-16 md:pb-24'

type State =
  | { kind: 'error' }
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { editable: boolean; guest: boolean; kind: 'ready'; note: LoadedNote }

/**
 * The note at `/n/<id>`, loaded in the browser: with its secret when it is one of this browser's guest notes
 * (src/utilities/notes-api.ts adds the header), with the login cookie otherwise. `id` is `null` for a URL that is not a
 * note id. Editable for the holder of a guest note's secret, the note's owner and admins; read-only for everyone else.
 */
export const NotePage = ({ id }: { id: number | null }) => {
  const { loading, user } = useSession()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Wait for the session: it tells who may edit, and claims this browser's guest notes after a login first
    if (loading || id === null) return
    let cancelled = false
    const load = async () => {
      try {
        const note = await getNote(id)
        if (cancelled) return
        if (!note) {
          setState({ kind: 'missing' })
          return
        }
        const guest = Boolean(getGuestNote(id)) && note.owner === null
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
  }, [attempt, id, loading, user])

  if (id === null || state.kind === 'missing') {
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
        <article aria-busy="true" aria-label="Loading the note" className={articleClass}>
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
 * A loaded note in the editor, saved automatically: about SAVE_DELAY after the last change, one request at a time (a
 * change made while a save runs is sent when it ends), and once more when the tab is closed or hidden. A failed save
 * keeps the text and shows "Couldn't save" with Retry; the next change tries again too.
 */
const NoteDocument = ({
  editable,
  guest,
  note,
}: {
  editable: boolean
  guest: boolean
  note: LoadedNote
}) => {
  const [title, setTitle] = useState(note.title || NOTE_UNTITLED)
  const [status, setStatus] = useState<SaveStatus | null>(null)
  // The newest document not sent yet; `null` when everything is saved or on its way
  const pending = useRef<unknown[] | null>(null)
  const saving = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const saved = useCallback(
    (savedTitle: string) => {
      if (guest) setGuestNoteTitle(note.id, savedTitle)
      else {
        window.dispatchEvent(
          new CustomEvent<NoteSavedDetail>(NOTE_SAVED_EVENT, {
            detail: { id: note.id, title: savedTitle },
          }),
        )
      }
    },
    [guest, note.id],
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
        try {
          await saveNote(note.id, { content, title: nextTitle })
        } catch {
          // Keep the text: the newest document is sent on Retry or with the next change
          pending.current ??= content
          setStatus('error')
          return
        }
        saved(nextTitle)
      }
      setStatus('saved')
    } finally {
      saving.current = false
    }
  }, [note.id, saved])

  const onChange = useCallback(
    (document: unknown[]) => {
      pending.current = document
      setTitle(noteTitleFrom(document))
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), SAVE_DELAY)
    },
    [flush],
  )

  // Closing or leaving the tab: send what is not saved yet, in a request that outlives the page. Browsers cap such
  // requests at 64 KB; a larger note relies on its last debounced save
  useEffect(() => {
    const sendNow = () => {
      const content = pending.current
      if (!content) return
      const data = { content, title: noteTitleFrom(content) }
      if (!fitsKeepalive(data)) return
      pending.current = null
      clearTimeout(timer.current)
      saveNote(note.id, data, { keepalive: true }).then(
        () => saved(data.title),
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
  }, [note.id, saved])

  const retry = useCallback(() => void flush(), [flush])

  return (
    <>
      <WorkspaceTopBar
        guestNoteId={guest ? note.id : undefined}
        onRetry={retry}
        saveStatus={editable ? status : null}
        title={title}
      />
      <article aria-label="Note" className={articleClass}>
        <NoteEditor
          editable={editable}
          initialContent={Array.isArray(note.content) ? (note.content as NoteBlock[]) : null}
          onChange={editable ? onChange : undefined}
        />
      </article>
    </>
  )
}
