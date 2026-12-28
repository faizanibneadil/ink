'use client'
import { type ReactNode, useEffect, useMemo, useRef } from 'react'

import { usePathname } from 'next/navigation'

import { type NoteBlock, NoteEditor, type useNoteAutosave } from '@ink/editor'

import { NoteChangedDialog } from '@/components/Frontend/NoteChangedDialog'
import { useSession } from '@/components/Frontend/SessionProvider'
import { SAVE_NOTE_EVENT } from '@/constants'
import { ink } from '@/utilities/notes-api'
import { cn } from '@ink/ui/lib/utils'

/** An empty note: a title, with the cursor in it, and a line of text. */
const NEW_NOTE: NoteBlock[] = [{ props: { level: 1 }, type: 'heading' }, { type: 'paragraph' }]

/** A note's column: bare text in the middle of the page, as wide on the landing page as at the note's own address. */
export const noteColumn = 'mx-auto w-full max-w-[748px] px-6 max-[760px]:px-5'

const alertAction =
  'flex min-h-11 cursor-pointer items-center rounded-md px-2 font-medium underline outline-none focus-visible:outline-2 focus-visible:outline-green-700'

const AlertButton = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button
    className={alertAction}
    onClick={onClick}
    type="button"
  >
    {children}
  </button>
)

/** The note itself, on the landing page and at its own address. Saving is silent; only a failed save, or one that would replace newer text, says so. */
export const NoteCanvas = ({
  children,
  className,
  content,
  editable = true,
  label,
  onChange,
  save: { discard, flush, keep, noteId, overwrite, retry, status },
}: {
  children?: ReactNode
  className?: string
  /** The note's blocks; empty for a note nothing was written in. */
  content: unknown
  editable?: boolean
  label: string
  onChange: (document: unknown[]) => void
  save: Pick<
    ReturnType<typeof useNoteAutosave>,
    'discard' | 'flush' | 'keep' | 'noteId' | 'overwrite' | 'retry' | 'status'
  >
}) => {
  const section = useRef<HTMLElement>(null)
  const pathname = usePathname()
  useEffect(() => {
    const save = (event: Event) => {
      const saved = flush()
      // Logging out waits for it, and text that can't be saved now is kept for the next login
      ;(event as CustomEvent<Promise<unknown>[] | null>).detail?.push(saved.then((all) => all || keep()))
    }
    window.addEventListener(SAVE_NOTE_EVENT, save)
    return () => window.removeEventListener(SAVE_NOTE_EVENT, save)
  }, [flush, keep])

  // Typing # links to another of the visitor's notes
  const userId = useSession().user?.id ?? null
  const noteLinks = useMemo(() => ink.noteLinks({ noteId, userId }), [noteId, userId])

  const written = Array.isArray(content) && content.length > 0

  return (
    <section
      aria-label={label}
      className={cn('note-canvas flex flex-col', className)}
      ref={section}
      data-empty={(editable && !written) || undefined}
    >
      {children}
      {/* The slot is not on the page, so the note toolbar is left out: the fonts are in the menu of selected text */}
      <NoteEditor
        editable={editable}
        initialContent={written ? (content as NoteBlock[]) : editable ? NEW_NOTE : null}
        noteLinks={noteLinks}
        onChange={editable ? onChange : undefined}
        toolbarSlotId="no-note-toolbar"
      />
      {status === 'error' && (
        <div
          className="sticky bottom-4 z-10 flex items-center gap-3 self-start rounded-[12px] border border-border bg-background py-1 pr-2 pl-4"
          role="alert"
        >
          <span className="text-destructive">Couldn&apos;t save your note.</span>
          <AlertButton onClick={retry}>Retry</AlertButton>
        </div>
      )}
      {status === 'limited' && (
        <div
          className="sticky bottom-4 z-10 flex items-center gap-x-3 self-start rounded-[12px] border border-border bg-background py-1 pr-2 pl-4"
          role="alert"
        >
          <span className="py-2">
            Too many saves in a short time. Keep this page open: your text saves by itself in about a
            minute.
          </span>
          <AlertButton onClick={retry}>Retry</AlertButton>
        </div>
      )}
      {status === 'too-large' && (
        <div
          className="sticky bottom-4 z-10 self-start rounded-[12px] border border-border bg-background px-4 py-3"
          role="alert"
        >
          <span className="text-destructive">This note is over 1 MB, so your last changes are not saved.</span>{' '}
          Make it shorter, or move part of it to a new note.
        </div>
      )}
      {status === 'signed-out' && (
        <div
          className="sticky bottom-4 z-10 flex flex-wrap items-center gap-x-3 self-start rounded-[12px] border border-border bg-background py-1 pr-2 pl-4"
          role="alert"
        >
          <span>You&apos;re signed out. Your text is kept in this browser.</span>
          {/* A full page load: this page still takes the visitor for logged in */}
          <a className={alertAction} href={`/login?${new URLSearchParams({ next: pathname })}`}>
            Sign in to save it
          </a>
        </div>
      )}
      <NoteChangedDialog
        getText={() => section.current?.querySelector<HTMLElement>('.bn-editor')?.innerText ?? ''}
        noteId={noteId}
        onLoadLatest={() => {
          discard()
          window.location.reload()
        }}
        onSaveMine={overwrite}
        open={status === 'conflict'}
      />
    </section>
  )
}
