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

/* Placeholder content: notes are not loaded or saved yet, so every visit starts from this and edits are not kept */
const DUMMY_CONTENT: PartialBlock<typeof schema.blockSchema>[] = [
  { type: 'heading', props: { level: 1 }, content: 'Getting started' },
  {
    type: 'paragraph',
    content:
      'Welcome to Ink. This is a block editor: every paragraph, heading or list item is a block.',
  },
  { type: 'heading', props: { level: 2 }, content: 'Try it' },
  {
    type: 'bulletListItem',
    content: 'Type "/" for the block menu: headings, lists, quotes, code, tables...',
  },
  { type: 'bulletListItem', content: 'Select text to bold, italicize, color or link it' },
  { type: 'bulletListItem', content: 'Drag a block by the handle on its left to move it' },
  { type: 'checkListItem', props: { checked: true }, content: 'Open a note' },
  { type: 'checkListItem', content: 'Write something' },
  { type: 'heading', props: { level: 2 }, content: 'Code' },
  {
    type: 'codeBlock',
    props: { language: 'typescript' },
    content:
      "const greet = (name: string) => {\n  return `Hello, ${name}!`\n}\n\nconsole.log(greet('Ink'))",
  },
  { type: 'paragraph' },
]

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

/**
 * The note editor (BlockNote, with its shadcn UI so it takes the site's theme, light and dark). Static for now:
 * it starts from placeholder content and nothing is saved. Browser-only: load it through NoteEditor.
 */
const Editor = () => {
  const editor = useCreateBlockNote({
    extensions: [codeHighlightingExtension],
    initialContent: DUMMY_CONTENT,
    schema,
  })
  // The site's theme, not the device's: BlockNote would otherwise follow the device, so a light page on a dark
  // device got the dark editor (light text on a light page). The editor is browser-only, so the server value is unused
  const dark = useSyncExternalStore(subscribeToTheme, isSiteDark, () => false)

  // BlockNote's table handles, but with add-row / add-column bars cut to the table's scroll box (TableExtendButton.tsx)
  return (
    <BlockNoteView
      className="note-editor"
      editor={editor}
      tableHandles={false}
      theme={dark ? 'dark' : 'light'}
    >
      <TableHandlesController extendButton={TableExtendButton} />
    </BlockNoteView>
  )
}

export default Editor
