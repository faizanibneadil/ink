'use client'
import { type ReactNode, useEffect } from 'react'

import { type NoteBlock, NoteEditor, type useNoteAutosave } from '@ink/editor'

import { SAVE_NOTE_EVENT } from '@/constants'
import { cn } from '@ink/ui/lib/utils'

/** An empty note: a title, with the cursor in it, and a line of text. */
const NEW_NOTE: NoteBlock[] = [{ props: { level: 1 }, type: 'heading' }, { type: 'paragraph' }]

/** A note's column: bare text in the middle of the page, as wide on the landing page as at the note's own address. */
export const noteColumn = 'mx-auto w-full max-w-[748px] px-6 max-[760px]:px-5'

const AlertButton = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button
    className="flex min-h-11 cursor-pointer items-center rounded-md px-2 font-medium underline outline-none focus-visible:outline-2 focus-visible:outline-green-700"
    onClick={onClick}
    type="button"
  >
    {children}
  </button>
)

/** The note itself, on the landing page and at its own address. Saving is silent; only a failed save says so. */
export const NoteCanvas = ({
  children,
  className,
  content,
  editable = true,
  label,
  onChange,
  save: { discard, flush, overwrite, retry, status },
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
    'discard' | 'flush' | 'overwrite' | 'retry' | 'status'
  >
}) => {
  useEffect(() => {
    const save = () => void flush()
    window.addEventListener(SAVE_NOTE_EVENT, save)
    return () => window.removeEventListener(SAVE_NOTE_EVENT, save)
  }, [flush])

  const written = Array.isArray(content) && content.length > 0

  return (
    <section
      aria-label={label}
      className={cn('note-canvas flex flex-col', className)}
      data-empty={(editable && !written) || undefined}
    >
      {children}
      {/* The slot is not on the page, so the note toolbar is left out: the fonts are in the menu of selected text */}
      <NoteEditor
        editable={editable}
        initialContent={written ? (content as NoteBlock[]) : editable ? NEW_NOTE : null}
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
      {status === 'conflict' && (
        <div
          className="sticky bottom-4 z-10 flex flex-wrap items-center gap-x-3 self-start rounded-[12px] border border-border bg-background py-1 pr-2 pl-4"
          role="alert"
        >
          <span className="text-destructive">This note was changed somewhere else.</span>
          <AlertButton
            onClick={() => {
              discard()
              window.location.reload()
            }}
          >
            Load that version
          </AlertButton>
          <AlertButton onClick={overwrite}>Keep mine</AlertButton>
        </div>
      )}
    </section>
  )
}
