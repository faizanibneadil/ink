'use client'
import { useEffect, useMemo, useState } from 'react'

import { Button } from '@ink/ui/components/button'

import { createInkClient, type InkClient, type InkClientOptions, type InkNote } from './client'
import type { EditorProps, NoteBlock } from './Editor'
import { getGuestNote } from './guest-notes'
import { NoteEditor } from './NoteEditor'
import { type SavedNote, type SaveStatus, useNoteAutosave } from './useNoteAutosave'

export type InkNoteEditorProps = Pick<EditorProps, 'onWidthChange' | 'toolbarSlotId' | 'width'> & {
  /** Class of the wrapper around the editor and its status line. */
  className?: string
  /** False: show the note read-only (nothing is saved). */
  editable?: boolean
  /** A new note's starting document (ignored with `noteId`). */
  initialContent?: NoteBlock[]
  /** The Ink note to edit. Without it, the first change creates a new note on Ink. */
  noteId?: string
  /** Called with the new note's id once the first change has created it (its page is `<Ink>/<id>`). */
  onNoteCreated?: (note: { guest: boolean; id: string }) => void
  /** Called after every save. */
  onSaved?: (note: SavedNote) => void
  /** Called as saving starts, ends or fails. */
  onStatusChange?: (status: SaveStatus | null) => void
  /**
   * Where and how notes are saved: everything createInkClient takes. `baseUrl` (default https://ink.devslix.com),
   * `headers` (e.g. an API key, for notes in an Ink account) and `credentials`. Leave it out for guest notes on Ink.
   * An inline object is fine: the editor only reconnects when a value in it changes.
   */
  options?: InkClientOptions
  /** Show the small "Saving… / Saved / Couldn't save · Retry" line under the editor (default true). */
  showStatus?: boolean
}

const STATUS_TEXT: Record<SaveStatus, string> = {
  conflict: 'Changed somewhere else',
  error: "Couldn't save",
  limited: 'Too many saves. Keep this page open: it saves again in a minute',
  saved: 'Saved',
  saving: 'Saving…',
  'signed-out': 'Signed out',
  'too-large': 'Over 1 MB, not saved. Make it shorter',
}

type Loaded =
  | { kind: 'error' }
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'ready'; note: InkNote | null }

/**
 * Ink's note editor, connected to Ink: every change is saved as an Ink note (useNoteAutosave), so the note opens on
 * Ink with all of its blocks, and Ink's editor shows exactly what was written here. With `noteId` it loads and edits
 * that note; without it, the first change creates a note (a guest note stored in this browser, or an Ink user's
 * when `options.headers` sends an API key).
 *
 * ```tsx
 * <InkNoteEditor noteId={theory.noteId} onNoteCreated={({ id }) => saveTheoryNoteId(id)} />
 * <InkNoteEditor options={{ baseUrl: '/api/ink' }} noteId={theory.noteId} />
 * ```
 */
export const InkNoteEditor = ({
  className,
  editable = true,
  initialContent,
  noteId,
  onNoteCreated,
  onSaved,
  onStatusChange,
  options,
  showStatus = true,
  ...editorProps
}: InkNoteEditorProps) => {
  // One client per set of options values (not per object), so a new inline `options` each render changes nothing
  const optionsKey = JSON.stringify([options?.baseUrl, options?.credentials, options?.headers])
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the values, see optionsKey
  const client = useMemo(() => createInkClient(options), [optionsKey])
  const [loaded, setLoaded] = useState<Loaded>(
    noteId === undefined ? { kind: 'ready', note: null } : { kind: 'loading' },
  )
  const [attempt, setAttempt] = useState(0)
  // The note made here, once it has to be loaded again
  const [createdId, setCreatedId] = useState<string>()
  const openId = noteId ?? createdId

  useEffect(() => {
    if (openId === undefined) return
    let cancelled = false
    client.getNote(openId).then(
      (note) => !cancelled && setLoaded(note ? { kind: 'ready', note } : { kind: 'missing' }),
      () => !cancelled && setLoaded({ kind: 'error' }),
    )
    return () => {
      cancelled = true
    }
  }, [attempt, client, openId])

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
      onReload={(id) => {
        setCreatedId(id)
        setLoaded({ kind: 'loading' })
        setAttempt((n) => n + 1)
      }}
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
  onReload,
  onSaved,
  onStatusChange,
  showStatus,
  ...editorProps
}: Omit<InkNoteEditorProps, 'noteId' | 'options'> & {
  client: InkClient
  note: InkNote | null
  /** Loads the note again. */
  onReload: (id: string) => void
}) => {
  const { discard, noteId, onChange, overwrite, retry, status } = useNoteAutosave({
    client,
    guest: note ? Boolean(getGuestNote(note.id)) && note.owner === null : false,
    note,
    onCreated: onNoteCreated,
    onSaved,
  })

  const noteLinks = useMemo(() => client.noteLinks({ noteId }), [client, noteId])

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
        noteLinks={noteLinks}
        onChange={editable ? onChange : undefined}
      />
      {showStatus && editable && status && (
        <div
          aria-live="polite"
          className="flex items-center gap-2 px-2 text-xs text-muted-foreground"
        >
          <span>{STATUS_TEXT[status]}</span>
          {(status === 'error' || status === 'limited') && (
            <Button onClick={retry} size="xs" variant="link">
              Retry
            </Button>
          )}
          {status === 'conflict' && (
            <>
              <Button
                onClick={() => {
                  discard()
                  if (noteId !== null) onReload(noteId)
                }}
                size="xs"
                variant="link"
              >
                Load that version
              </Button>
              <Button onClick={overwrite} size="xs" variant="link">
                Keep mine
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
