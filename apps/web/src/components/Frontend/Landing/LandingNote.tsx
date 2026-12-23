'use client'
import { type MouseEvent, useCallback, useEffect, useRef, useState } from 'react'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { type NoteBlock, NoteEditor, useNoteAutosave } from '@ink/editor'

import { useSession } from '@/components/Frontend/SessionProvider'
import { announceSavedNote, useNoteList } from '@/components/Frontend/Sidebar'
import { LANDING_NOTE_STORAGE_KEY } from '@/constants'
import { getNote, ink, type LoadedNote, noteAccess } from '@/utilities/notes-api'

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
const keepNoteId = (id: number | null) => {
  try {
    if (id === null) sessionStorage.removeItem(LANDING_NOTE_STORAGE_KEY)
    else sessionStorage.setItem(LANDING_NOTE_STORAGE_KEY, String(id))
  } catch {
    // Storage refused (private mode): the note is still in the visitor's list ("Your notes")
  }
}

/** The section's id, for "Take a note" at the end of the page. */
const SECTION_ID = 'note'

/**
 * The landing page's note: an empty page, ready to write in. The address stays `/`. Nothing is stored until the first
 * change, which creates the note, a guest's in this browser or a logged-in user's in their account; it is then saved as
 * on the note page (useNoteAutosave), without a word unless a save fails.
 */
export const LandingNote = () => {
  const { loading, user } = useSession()
  const [open, setOpen] = useState<{ focus: boolean; key: string; note: LoadedNote | null }>({
    focus: false,
    key: 'empty',
    note: null,
  })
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
          setOpen({ focus: false, key: String(note.id), note })
        }
      },
      () => {}, // Not loaded: it is still in the visitor's list ("Your notes")
    )
    return () => {
      cancelled = true
    }
  }, [loading, user])

  return (
    <OpenNote
      focus={open.focus}
      guest={open.note !== null && noteAccess(open.note, user).guest}
      key={open.key}
      note={open.note}
      onNew={() => {
        keepNoteId(null)
        setOpen({ focus: true, key: `new-${Date.now()}`, note: null })
        window.scrollTo({ top: 0 })
      }}
      onWrite={onWrite}
    />
  )
}

const linkClass =
  'flex min-h-11 cursor-pointer items-center rounded-md outline-none hover:underline focus-visible:outline-2 focus-visible:outline-green-700'

const OpenNote = ({
  focus,
  guest,
  note,
  onNew,
  onWrite,
}: {
  focus: boolean
  guest: boolean
  note: LoadedNote | null
  onNew: () => void
  onWrite: () => void
}) => {
  const router = useRouter()
  const newest = useNoteList()?.[0]
  const slug = useRef(note?.slug ?? null)

  const {
    flush,
    noteId,
    onChange: save,
    retry,
    status,
  } = useNoteAutosave({
    client: ink,
    guest,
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
      onWrite()
      save(document)
    },
    [onWrite, save],
  )

  // Both leave this note: a failed save keeps the visitor here, with the text and Retry
  const startNew = async () => {
    if (await flush()) onNew()
  }
  const openNotes = async (event: MouseEvent) => {
    // A new tab or window, or no note here: the link as it is
    if (noteId === null || event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    if (await flush()) router.push(`/${slug.current}`)
  }

  return (
    <section
      aria-label="Your note"
      className="landing-note flex min-h-[812px] flex-col gap-[18px] pt-[72px] pb-3 max-[760px]:min-h-[680px] max-[760px]:pt-9"
      id={SECTION_ID}
    >
      <div className="flex-1">
        {/* The slot is not on the page, so the note toolbar is left out: here the fonts are in the menu of selected text */}
        <NoteEditor
          autoFocus={focus}
          initialContent={startContent(note)}
          onChange={onChange}
          toolbarSlotId="landing-note-has-no-toolbar"
        />
      </div>
      {status === 'error' && (
        <div
          className="sticky bottom-4 z-10 flex items-center gap-3 self-start rounded-[12px] border border-border bg-background py-1 pr-2 pl-4"
          role="alert"
        >
          <span className="text-destructive">Couldn&apos;t save your note.</span>
          <button className={`${linkClass} px-2 font-medium underline`} onClick={retry} type="button">
            Retry
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-x-7 text-[#5f6b64] dark:text-muted-foreground">
        {(noteId !== null || newest) && (
          <button className={linkClass} onClick={startNew} type="button">
            New note
          </button>
        )}
        {newest && (
          <Link className={linkClass} href={`/${newest.slug}`} onClick={openNotes}>
            Your notes
          </Link>
        )}
        <a className={linkClass} href="#about">
          What is Ink?
        </a>
      </div>
    </section>
  )
}

/** The page's closing action: back up to the note, with the cursor in it. */
export const TakeNoteButton = () => (
  <button
    className="min-h-[52px] cursor-pointer self-start rounded-[12px] bg-green-700 px-[26px] font-semibold text-white outline-none hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700"
    onClick={() => {
      window.scrollTo({ top: 0 })
      document
        .querySelector<HTMLElement>(`#${SECTION_ID} .bn-editor`)
        ?.focus({ preventScroll: true })
    }}
    type="button"
  >
    Take a note
  </button>
)
