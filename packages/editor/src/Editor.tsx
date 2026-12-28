'use client'
import '@blocknote/shadcn/style.css'

import { useEffect, useSyncExternalStore } from 'react'

import {
  BlockNoteSchema,
  combineByGroup,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
  defaultStyleSpecs,
  type PartialBlock,
} from '@blocknote/core'
import { filterSuggestionItems } from '@blocknote/core/extensions'
import { getDiagramSlashMenuItems } from '@blocknote/diagram-block'
import {
  FormattingToolbar,
  FormattingToolbarController,
  getDefaultReactSlashMenuItems,
  getFormattingToolbarItems,
  SuggestionMenuController,
  TableHandlesController,
  useBlockNoteEditor,
  useComponentsContext,
  useCreateBlockNote,
  useEditorState,
  usePortalElement,
} from '@blocknote/react'
import { BlockNoteView } from '@blocknote/shadcn'
import { TextTIcon } from '@phosphor-icons/react'

import { codeHighlightingExtension, createShadcnCodeBlock } from './CodeBlock'
import type { NoteLinkSource } from './client'
import { INK_URL } from './constants'
import { createDiagramBlock } from './DiagramBlock'
import { Font, NOTE_FONTS } from './editor-fonts'
import { NoteLink, NoteLinks } from './note-link'
import { NoteMenu } from './NoteMenu'
import { NoteToolbar, type NoteWidth } from './NoteToolbar'
import { TableExtendButton } from './TableExtendButton'

/** The blocks that hold a picture or another file. A note has no way to add one; the ones it already has still show. */
const FILE_BLOCKS = ['image', 'video', 'audio', 'file'] as const

/**
 * BlockNote's file blocks, but not made from pasted HTML or Markdown (`<img>`, `![]()`). A block copied within Ink does
 * not go through `parse`, so an old drawing can still be moved.
 */
const fileBlockSpecs = () => {
  const specs = { ...defaultBlockSpecs }
  for (const type of FILE_BLOCKS) {
    const spec = specs[type]
    Object.assign(specs, {
      [type]: { ...spec, implementation: { ...spec.implementation, parse: undefined } },
    })
  }
  return specs
}

/*
 * BlockNote's default blocks, with the code block drawn by shadcn's Code Block (CodeBlock.tsx), a diagram block
 * (DiagramBlock.tsx), and BlockNote's default styles plus the Font style (editor-fonts.tsx).
 * `noteLink` is a link to another note (note-link.tsx)
 */
const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...fileBlockSpecs(),
    codeBlock: createShadcnCodeBlock(),
    diagram: createDiagramBlock(),
  },
  inlineContentSpecs: { ...defaultInlineContentSpecs, noteLink: NoteLink },
  styleSpecs: { ...defaultStyleSpecs, font: Font },
})

/**
 * The formatting toolbar's font select: sets BlockNote's `font` style on the selected text (`editor.addStyles`), as in
 * BlockNote's Font style example, with the toolbar's own Select. "Default" removes it.
 */
const FontSelect = () => {
  const editor = useBlockNoteEditor<
    typeof schema.blockSchema,
    typeof schema.inlineContentSchema,
    typeof schema.styleSchema
  >()
  const Components = useComponentsContext()!
  const portalElement = usePortalElement()
  const font = useEditorState({
    editor,
    selector: ({ editor }) => {
      const active: unknown = editor.getActiveStyles().font
      return typeof active === 'string' ? active : undefined
    },
  })

  if (!editor.isEditable) return null
  const icon = <TextTIcon size={16} />
  return (
    <Components.FormattingToolbar.Select
      className="bn-select"
      items={[
        {
          icon,
          isSelected: !font,
          onClick: () => {
            editor.focus()
            if (font) editor.removeStyles({ font })
          },
          text: 'Default font',
        },
        ...NOTE_FONTS.map(({ family, label }) => ({
          icon,
          isSelected: font === family,
          onClick: () => {
            editor.focus()
            editor.addStyles({ font: family })
          },
          text: label,
        })),
      ]}
      portalElement={portalElement}
    />
  )
}

/** BlockNote's `/` menu without the file blocks, with the diagram block. */
const slashMenuItems = (editor: typeof schema.BlockNoteEditor) =>
  combineByGroup(
    getDefaultReactSlashMenuItems(editor).filter(
      // `key` is there, only not in BlockNote's type
      (item) => !(FILE_BLOCKS as readonly unknown[]).includes((item as { key?: string }).key),
    ),
    getDiagramSlashMenuItems(editor),
  )

/** A block of a note, as the editor takes it in `initialContent` (and as `editor.document` gives it back). */
export type NoteBlock = PartialBlock<
  typeof schema.blockSchema,
  typeof schema.inlineContentSchema
>

/**
 * Whether the site is dark: the `dark` class on <html> (shadcn's dark mode; in Ink set by the theme toggle or the
 * device's setting). Follows it as it changes.
 */
const subscribeToTheme = (onChange: () => void) => {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributeFilter: ['class'], attributes: true })
  return () => observer.disconnect()
}
const isSiteDark = () => document.documentElement.classList.contains('dark')

export type EditorProps = {
  /** True: the cursor is in the note as soon as the editor shows. */
  autoFocus?: boolean
  /** False: the note can be read, not changed. */
  editable?: boolean
  /**
   * The note's blocks. Read once, when the editor is created: remount the editor (a `key`) to show another note.
   * Empty or missing: one empty paragraph (BlockNote refuses an empty list).
   */
  initialContent?: NoteBlock[] | null
  /**
   * The notes this one can link to (`createInkClient().noteLinks()`): typing `#` lists them. Without it `#` is only
   * text, and links already in the note open on INK_URL.
   */
  noteLinks?: NoteLinkSource
  /** Called with the whole document (`editor.document`) after every change. */
  onChange?: (document: unknown[]) => void
  /** Called from the bottom toolbar's width buttons; without it, the toolbar has none. */
  onWidthChange?: (width: NoteWidth) => void
  /** Light or dark, on a site that does not use shadcn's `dark` class on <html>. Without it, the editor follows that. */
  theme?: 'dark' | 'light'
  /**
   * Id of the element the note toolbar (width, fonts) is drawn into, e.g. a slot at the bottom of a panel. Without it,
   * the toolbar is drawn right under the editor.
   */
  toolbarSlotId?: string
  /** The note's width, for the bottom toolbar's buttons. */
  width?: NoteWidth
}

/**
 * The note editor (BlockNote, with its shadcn UI so it takes the site's theme, light and dark). Saving is up to the
 * caller (`onChange`). Browser-only: render it through NoteEditor (index.ts), which loads it in the browser.
 */
export const Editor = ({
  autoFocus = false,
  editable = true,
  initialContent,
  noteLinks,
  onChange,
  onWidthChange,
  theme,
  toolbarSlotId,
  width = 'default',
}: EditorProps) => {
  const editor = useCreateBlockNote({
    autofocus: autoFocus && 'start',
    extensions: [
      codeHighlightingExtension,
      NoteLinks({
        menu: Boolean(noteLinks?.findNotes),
        noteUrl: noteLinks?.noteUrl ?? ((id) => `${INK_URL}/${encodeURIComponent(id)}`),
      }),
    ],
    initialContent: initialContent?.length ? initialContent : undefined,
    schema,
  })
  const getTitles = noteLinks?.getTitles
  // The notes linked here may have been renamed since. Only shown, not saved: opening a note does not change it
  useEffect(() => {
    const ids = new Set<string>()
    editor.prosemirrorState.doc.descendants((node) => {
      if (node.type.name === 'noteLink') ids.add(String(node.attrs.noteId))
    })
    if (!getTitles || !ids.size) return
    getTitles([...ids]).then(
      (notes) =>
        editor.getExtension(NoteLinks)?.store.setState((state) => ({
          ...state,
          titles: new Map([...state.titles, ...notes.map(({ id, title }) => [id, title] as const)]),
        })),
      () => {}, // The titles they had when they were linked stay
    )
  }, [editor, getTitles])
  // The site's theme, not the device's: BlockNote would otherwise follow the device, so a light page on a dark
  // device got the dark editor (light text on a light page). The editor is browser-only, so the server value is unused
  const dark = useSyncExternalStore(subscribeToTheme, isSiteDark, () => false)

  // BlockNote's table handles, but with add-row / add-column bars cut to the table's scroll box (TableExtendButton.tsx);
  // BlockNote's formatting toolbar with the font select added; the note's floating toolbar (NoteToolbar.tsx)
  return (
    <BlockNoteView
      className="note-editor"
      editable={editable}
      editor={editor}
      filePanel={false}
      formattingToolbar={false}
      onChange={() => onChange?.(editor.document)}
      slashMenu={false}
      tableHandles={false}
      theme={theme ?? (dark ? 'dark' : 'light')}
    >
      <TableHandlesController extendButton={TableExtendButton} />
      <FormattingToolbarController
        formattingToolbar={() => (
          <FormattingToolbar>
            {getFormattingToolbarItems().filter(({ key }) => key !== 'replaceFileButton')}
            <FontSelect key="fontSelect" />
          </FormattingToolbar>
        )}
      />
      <SuggestionMenuController
        getItems={async (query) => filterSuggestionItems(slashMenuItems(editor), query)}
        shouldOpen={(state) => !state.selection.$from.parent.type.isInGroup('tableContent')}
        triggerCharacter="/"
      />
      {editable && noteLinks?.findNotes && <NoteMenu findNotes={noteLinks.findNotes} />}
      <NoteToolbar
        editable={editable}
        editor={editor}
        onWidthChange={onWidthChange}
        slotId={toolbarSlotId}
        width={width}
      />
    </BlockNoteView>
  )
}

export default Editor
