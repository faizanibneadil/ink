'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

import { useNoteAutosave } from '@ink/editor'

import { NoteCanvas } from '@/components/Frontend/NoteCanvas'
import { useSession } from '@/components/Frontend/SessionProvider'
import { announceSavedNote } from '@/components/Frontend/Sidebar'
import { LANDING_NOTE_STORAGE_KEY } from '@/constants'
import { getNote, ink, type LoadedNote, noteAccess } from '@/utilities/notes-api'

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
    // Storage refused (private mode): the note is still in the visitor's list (the sidebar)
  }
}

/**
 * The landing page's note: an empty page, ready to write in. The address stays `/`. Nothing is stored until the first
 * change, which creates the note, a guest's in this browser or a logged-in user's in their account; it is then saved as
 * on the note page (useNoteAutosave), without a word unless a save fails.
 */
export const LandingNote = () => {
  const { loading, user } = useSession()
  const [kept, setKept] = useState<LoadedNote | null>(null)
  // The visitor wrote in the empty note before the kept one had loaded: leave theirs alone
  const written = useRef(false)
  const onWrite = useCallback(() => {
    written.current = true
  }, [])

  useEffect(() => {
    // After the session: it claims this browser's guest notes after a login first
    const id = loading || written.current ? null : keptNoteId()
    if (id === null) return
    let cancelled = false
    getNote(id).then(
      (note) => {
        if (!cancelled && !written.current && note && noteAccess(note, user).editable) {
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
    <OpenNote
      guest={kept !== null && noteAccess(kept, user).guest}
      key={kept?.id ?? 'empty'}
      note={kept}
      onWrite={onWrite}
    />
  )
}

const OpenNote = ({
  guest,
  note,
  onWrite,
}: {
  guest: boolean
  note: LoadedNote | null
  onWrite: () => void
}) => {
  const autosave = useNoteAutosave({
    client: ink,
    guest,
    note: note && { id: note.id, slug: note.slug },
    onCreated: ({ id }) => keepNoteId(id),
    onSaved: announceSavedNote,
  })
  const { onChange: save } = autosave
  const onChange = useCallback(
    (document: unknown[]) => {
      onWrite()
      save(document)
    },
    [onWrite, save],
  )

  return (
    <NoteCanvas
      className="pt-[72px] max-[760px]:pt-9"
      content={note?.content}
      label="Your note"
      onChange={onChange}
      save={autosave}
    />
  )
}
