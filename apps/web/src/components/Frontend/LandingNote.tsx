'use client'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useNoteAutosave } from '@ink/editor'

import { NoteCanvas } from '@/components/Frontend/NoteCanvas'
import { useSession } from '@/components/Frontend/SessionProvider'
import { SharePopover } from '@/components/Frontend/SharePopover'
import { announceSavedNote } from '@/components/Frontend/Sidebar'
import { SiteHeader } from '@/components/Frontend/SiteHeader'
import { WithAds } from '@/components/Frontend/WithAds'
import { LANDING_NOTE_STORAGE_KEY, NOTE_DELETED_EVENT } from '@/constants'
import type { SiteImage } from '@/utilities/getSiteSettings'
import { ink, type LoadedNote, noteAccess, openNote } from '@/utilities/notes-api'

/** The note written on this page, for this tab only: a refresh or the way back from Google opens it again. */
const keptNoteId = () => {
  try {
    return sessionStorage.getItem(LANDING_NOTE_STORAGE_KEY)
  } catch {
    return null
  }
}
const keepNoteId = (id: string) => {
  try {
    sessionStorage.setItem(LANDING_NOTE_STORAGE_KEY, id)
  } catch {
    // Storage refused (private mode): the note is still in the visitor's list (the sidebar)
  }
}

/**
 * The landing page's header and note: an empty page, ready to write in. The address stays `/`. Nothing is stored until the first
 * change, which creates the note, a guest's in this browser or a logged-in user's in their account; it is then saved as
 * on the note page (useNoteAutosave), without a word unless a save fails. From then on the header has its Share button.
 * `children` stand under the note.
 */
export const LandingNote = ({
  children,
  ...site
}: {
  children?: ReactNode
  googleEnabled: boolean
  logo: SiteImage | null
}) => {
  const { loading, user } = useSession()
  const [kept, setKept] = useState<LoadedNote | null>(null)
  // Counts the notes deleted while open here, each replaced by a new empty one
  const [deleted, setDeleted] = useState(0)
  // Where the open note puts its Share button: the header stays as it is when the kept note replaces the empty one
  const [shareSlot, setShareSlot] = useState<HTMLElement | null>(null)
  // The visitor wrote in the empty note before the kept one had loaded: leave theirs alone
  const written = useRef(false)
  const onWrite = useCallback(() => {
    written.current = true
  }, [])

  const onDeleted = useCallback(() => {
    setKept(null)
    setDeleted((count) => count + 1)
  }, [])

  useEffect(() => {
    // After the session: it claims this browser's guest notes after a login first
    const id = loading || written.current ? null : keptNoteId()
    if (id === null) return
    let cancelled = false
    openNote(id, user).then(
      (note) => {
        if (!cancelled && !written.current && note && noteAccess(note, user).manages) {
          setKept(note)
        }
      },
      () => {}, // Not loaded: it is still in the visitor's list (the sidebar)
    )
    return () => {
      cancelled = true
    }
  }, [loading, user])

  return (
    <>
      <SiteHeader {...site} next="/">
        <div className="contents" ref={setShareSlot} />
      </SiteHeader>
      <WithAds width={700}>
        <OpenNote
          guest={kept !== null && noteAccess(kept, user).guest}
          key={kept?.id ?? `empty-${deleted}`}
          note={kept}
          onDeleted={onDeleted}
          onWrite={onWrite}
          shareSlot={shareSlot}
        />
        {children}
      </WithAds>
    </>
  )
}

const OpenNote = ({
  guest,
  note,
  onDeleted,
  onWrite,
  shareSlot,
}: {
  guest: boolean
  note: LoadedNote | null
  /** Called when this note is deleted in the sidebar. */
  onDeleted: () => void
  onWrite: () => void
  shareSlot: HTMLElement | null
}) => {
  const { user } = useSession()
  const autosave = useNoteAutosave({
    client: ink,
    guest,
    note,
    onCreated: ({ id }) => keepNoteId(id),
    onSaved: announceSavedNote,
    userId: user?.id,
  })
  const { noteId, onChange: save } = autosave
  useEffect(() => {
    const listener = (event: Event) => {
      if ((event as CustomEvent<string>).detail === noteId) onDeleted()
    }
    window.addEventListener(NOTE_DELETED_EVENT, listener)
    return () => window.removeEventListener(NOTE_DELETED_EVENT, listener)
  }, [noteId, onDeleted])
  const onChange = useCallback(
    (document: unknown[]) => {
      onWrite()
      save(document)
    },
    [onWrite, save],
  )

  return (
    <>
      {shareSlot &&
        autosave.noteId !== null &&
        createPortal(
          <SharePopover
            access={autosave.guest ? 'guest' : 'owner'}
            flush={autosave.flush}
            note={note ?? { id: autosave.noteId }}
          />,
          shareSlot,
        )}
      <NoteCanvas
        className="pt-[72px] max-[760px]:pt-9"
        content={note?.content}
        label="Your note"
        onChange={onChange}
        save={autosave}
      />
    </>
  )
}
