'use client'
import { useEffect, useState } from 'react'

import { Button } from '@ink/ui/components/button'

import { createInkClient, type InkClient, type InkNote } from './client'
import type { EditorProps, NoteBlock } from './Editor'
import { getGuestNote } from './guest-notes'
import { NoteEditor } from './NoteEditor'
import { type SavedNote, type SaveStatus, useNoteAutosave } from './useNoteAutosave'

export type InkNoteEditorProps = Pick<EditorProps, 'onWidthChange' | 'toolbarSlotId' | 'width'> & {
  /** Class of the wrapper around the editor and its status line. */
  className?: string
  /** The Ink site and credentials notes are saved with. Default: Ink itself (https://ink.devslix.com), as a guest. */
  client?: InkClient
  /** False: show the note read-only (nothing is saved). */
  editable?: boolean
  /** A new note's starting document (ignored with `noteId`). */
  initialContent?: NoteBlock[]
  /** The Ink note to edit. Without it, the first change creates a new note on Ink. */
  noteId?: number
  /** Called with the new note's id and slug once the first change has created it (its page is `<Ink>/<slug>`). */
  onNoteCreated?: (note: { guest: boolean; id: number; slug: string }) => void
  /** Called after every save. */
  onSaved?: (note: SavedNote) => void
  /** Called as saving starts, ends or fails. */
  onStatusChange?: (status: SaveStatus | null) => void
  /** Show the small "Saving… / Saved / Couldn't save · Retry" line under the editor (default true). */
  showStatus?: boolean
}

let defaultClient: InkClient | undefined

const STATUS_TEXT: Record<SaveStatus, string> = {
  error: "Couldn't save",
  saved: 'Saved',
  saving: 'Saving…',
}

type Loaded =
  | { kind: 'error' }
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'ready'; note: InkNote | null }

/**
 * Ink's note editor, connected to Ink: every change is saved as an Ink note (useNoteAutosave), so the note opens on
 * Ink with all of its blocks, and Ink's editor shows exactly what was written here. With `noteId` it loads and edits
 * that note; without it, the first change creates a note (a guest note stored in this browser, or the signed-in
 * user's when the client sends an API key).
 *
 * ```tsx
 * <InkNoteEditor onNoteCreated={({ id }) => saveTheoryNoteId(id)} noteId={theory.noteId} />
 * ```
 */
export const InkNoteEditor = ({
  className,
  client: clientProp,
  editable = true,
  initialContent,
  noteId,
  onNoteCreated,
  onSaved,
  onStatusChange,
  showStatus = true,
  ...editorProps
}: InkNoteEditorProps) => {
  const client = clientProp ?? (defaultClient ??= createInkClient())
  const [loaded, setLoaded] = useState<Loaded>(
    noteId === undefined ? { kind: 'ready', note: null } : { kind: 'loading' },
  )
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (noteId === undefined) return
    let cancelled = false
    client.getNote(noteId).then(
      (note) => !cancelled && setLoaded(note ? { kind: 'ready', note } : { kind: 'missing' }),
      () => !cancelled && setLoaded({ kind: 'error' }),
    )
    return () => {
      cancelled = true
    }
  }, [attempt, client, noteId])

  if (loaded.kind === 'loading') {
    return (
      <div
        aria-busy="true"
        aria-label="Loading the note"
        className={`min-h-80 ${className ?? ''}`}
      />
    )
  }
  if (loaded.kind !== 'ready') {
    return (
      <div
        className={`flex flex-col items-start gap-3 text-sm text-muted-foreground ${className ?? ''}`}
        role="status"
      >
        <p>
          {loaded.kind === 'missing'
            ? "This note doesn't exist or is private."
            : "Couldn't load this note."}
        </p>
        {loaded.kind === 'error' && (
          <Button
            onClick={() => {
              setLoaded({ kind: 'loading' })
              setAttempt((n) => n + 1)
            }}
            size="sm"
            variant="outline"
          >
            Try again
          </Button>
        )}
      </div>
    )
  }
  return (
    <ConnectedEditor
      {...editorProps}
      className={className}
      client={client}
      editable={editable}
      initialContent={initialContent}
      key={loaded.note?.id ?? 'new'}
      note={loaded.note}
      onNoteCreated={onNoteCreated}
      onSaved={onSaved}
      onStatusChange={onStatusChange}
      showStatus={showStatus}
    />
  )
}

const ConnectedEditor = ({
  className,
  client,
  editable,
  initialContent,
  note,
  onNoteCreated,
  onSaved,
  onStatusChange,
  showStatus,
  ...editorProps
}: Omit<InkNoteEditorProps, 'client' | 'noteId'> & { client: InkClient; note: InkNote | null }) => {
  const { onChange, retry, status } = useNoteAutosave({
    client,
    guest: note ? Boolean(getGuestNote(note.id)) && note.owner === null : false,
    note: note ? { id: note.id, slug: note.slug } : null,
    onCreated: onNoteCreated,
    onSaved,
  })

  useEffect(() => {
    onStatusChange?.(status)
  }, [onStatusChange, status])

  return (
    <div className={className}>
      <NoteEditor
        {...editorProps}
        editable={editable}
        initialContent={
          note
            ? Array.isArray(note.content)
              ? (note.content as NoteBlock[])
              : null
            : initialContent
        }
        onChange={editable ? onChange : undefined}
      />
      {showStatus && editable && status && (
        <div
          aria-live="polite"
          className="flex items-center gap-2 px-2 text-xs text-muted-foreground"
        >
          <span>{STATUS_TEXT[status]}</span>
          {status === 'error' && (
            <Button onClick={retry} size="xs" variant="link">
              Retry
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
