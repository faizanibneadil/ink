/*
 * @ink/editor: Ink's note editor (BlockNote with shadcn's UI, Shiki code blocks, fonts, Notion-like tables).
 *
 * This entry stays light: NoteEditor loads the editor's code (BlockNote, Shiki) in the browser only, when it first
 * shows. Import `@ink/editor/editor` for the Editor component itself, and `@ink/editor/styles.css` in the site's CSS.
 */
export { NoteEditor } from './NoteEditor'
export type { EditorProps, NoteBlock } from './Editor'
export type { NoteWidth } from './NoteToolbar'
export { NOTE_FONTS } from './fonts'
