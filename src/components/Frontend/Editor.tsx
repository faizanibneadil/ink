'use client'
import '@blocknote/shadcn/style.css'

import { useSyncExternalStore } from 'react'

import { BlockNoteSchema, defaultBlockSpecs, type PartialBlock } from '@blocknote/core'
import { TableHandlesController, useCreateBlockNote } from '@blocknote/react'
import { BlockNoteView } from '@blocknote/shadcn'

import { codeHighlightingExtension, createShadcnCodeBlock } from './CodeBlock'
import { TableExtendButton } from './TableExtendButton'

/* BlockNote's default blocks, with the code block drawn by shadcn's Code Block (CodeBlock.tsx) */
const schema = BlockNoteSchema.create({
  blockSpecs: { ...defaultBlockSpecs, codeBlock: createShadcnCodeBlock() },
})

/** A block of a note, as the editor takes it in `initialContent` (and as `editor.document` gives it back). */
export type NoteBlock = PartialBlock<typeof schema.blockSchema>

/**
 * Whether the site is dark: the `dark` class on <html>, set from the theme toggle or the device's setting
 * (src/app/(frontend)/layout.tsx, ThemeToggle.tsx). Follows it as it changes.
 */
const subscribeToTheme = (onChange: () => void) => {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributeFilter: ['class'], attributes: true })
  return () => observer.disconnect()
}
const isSiteDark = () => document.documentElement.classList.contains('dark')

export type EditorProps = {
  /** False: the note can be read, not changed. */
  editable?: boolean
  /**
   * The note's blocks. Read once, when the editor is created: remount the editor (a `key`) to show another note.
   * Empty or missing: one empty paragraph (BlockNote refuses an empty list).
   */
  initialContent?: NoteBlock[] | null
  /** Called with the whole document (`editor.document`) after every change. */
  onChange?: (document: unknown[]) => void
}

/**
 * The note editor (BlockNote, with its shadcn UI so it takes the site's theme, light and dark). Saving is up to the
 * caller (`onChange`). Browser-only: load it through NoteEditor.
 */
const Editor = ({ editable = true, initialContent, onChange }: EditorProps) => {
  const editor = useCreateBlockNote({
    extensions: [codeHighlightingExtension],
    initialContent: initialContent?.length ? initialContent : undefined,
    schema,
  })
  // The site's theme, not the device's: BlockNote would otherwise follow the device, so a light page on a dark
  // device got the dark editor (light text on a light page). The editor is browser-only, so the server value is unused
  const dark = useSyncExternalStore(subscribeToTheme, isSiteDark, () => false)

  // BlockNote's table handles, but with add-row / add-column bars cut to the table's scroll box (TableExtendButton.tsx)
  return (
    <BlockNoteView
      className="note-editor"
      editable={editable}
      editor={editor}
      onChange={() => onChange?.(editor.document)}
      tableHandles={false}
      theme={dark ? 'dark' : 'light'}
    >
      <TableHandlesController extendButton={TableExtendButton} />
    </BlockNoteView>
  )
}

export default Editor
