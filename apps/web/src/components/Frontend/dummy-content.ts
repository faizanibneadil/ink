import type { NoteBlock } from '@ink/editor'

/* The home page's "Getting started" note: every visit starts from this; the first edit saves it as a new note */
export const DUMMY_CONTENT: NoteBlock[] = [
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

/** The home page note's title (its first heading). */
export const DUMMY_TITLE = 'Getting started'
