/*
 * @ink/editor: Ink's note editor (BlockNote with shadcn's UI, Shiki code blocks, Mermaid diagrams, fonts, Notion-like tables).
 *
 * This entry stays light: NoteEditor loads the editor's code (BlockNote, Shiki) in the browser only, when it first
 * shows. Import `@ink/editor/editor` for the Editor component itself, and `@ink/editor/styles.css` in the site's CSS.
 */
export { NoteEditor } from './NoteEditor'
export type { EditorProps, NoteBlock } from './Editor'
export type { NoteWidth } from './NoteToolbar'
export { NOTE_FONTS } from './fonts'

// Ink: notes saved on an Ink site (https://ink.devslix.com unless the client is given another baseUrl)
export {
  ApiError,
  createInkClient,
  fitsKeepalive,
  KEEPALIVE_MAX_BYTES,
  type InkClient,
  type InkClientOptions,
  type InkNote,
  type InkNoteListItem,
  type InkUser,
  type NoteLinkSource,
} from './client'
export * from './constants'
export {
  addGuestNote,
  getGuestNote,
  GUEST_NOTES_EVENT,
  type GuestNote,
  listGuestNotes,
  listGuestNotesOnServer,
  removeGuestNotes,
  subscribeToGuestNotes,
  updateGuestNote,
} from './guest-notes'
export { InkNoteEditor, type InkNoteEditorProps } from './InkNoteEditor'
export { noteTitleFrom } from './note-title'
export {
  getUnsavedNote,
  hasUnsavedNote,
  keepUnsavedNote,
  listUnsavedNotes,
  removeUnsavedNote,
  type UnsavedNote,
} from './unsaved-notes'
export {
  LIMIT_RETRY_DELAY,
  type NoteAutosaveOptions,
  SAVE_DELAY,
  type SavedNote,
  type SaveStatus,
  useNoteAutosave,
} from './useNoteAutosave'
