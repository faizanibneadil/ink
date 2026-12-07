'use client'
import '@blocknote/shadcn/style.css'

import type { PartialBlock } from '@blocknote/core'
import { useCreateBlockNote } from '@blocknote/react'
import { BlockNoteView } from '@blocknote/shadcn'

/* Placeholder content: notes are not loaded or saved yet, so every visit starts from this and edits are not kept */
const DUMMY_CONTENT: PartialBlock[] = [
  { type: 'heading', props: { level: 1 }, content: 'Getting started' },
  {
    type: 'paragraph',
    content: 'Welcome to Ink. This is a block editor: every paragraph, heading or list item is a block.',
  },
  { type: 'heading', props: { level: 2 }, content: 'Try it' },
  { type: 'bulletListItem', content: 'Type "/" for the block menu: headings, lists, quotes, code, tables...' },
  { type: 'bulletListItem', content: 'Select text to bold, italicize, color or link it' },
  { type: 'bulletListItem', content: 'Drag a block by the handle on its left to move it' },
  { type: 'checkListItem', props: { checked: true }, content: 'Open a note' },
  { type: 'checkListItem', content: 'Write something' },
  { type: 'paragraph' },
]

/**
 * The note editor (BlockNote, with its shadcn UI so it takes the site's theme, light and dark). Static for now:
 * it starts from placeholder content and nothing is saved. Browser-only: load it through NoteEditor.
 */
const Editor = () => {
  const editor = useCreateBlockNote({ initialContent: DUMMY_CONTENT })

  return <BlockNoteView className="note-editor" editor={editor} />
}

export default Editor
