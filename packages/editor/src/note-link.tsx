'use client'
import { createExtension, createStore, type ExtensionOptions } from '@blocknote/core'
import {
  createReactInlineContentSpec,
  type ReactCustomInlineContentRenderProps,
  useExtensionState,
} from '@blocknote/react'
import { FileTextIcon } from '@phosphor-icons/react'
import { Plugin } from 'prosemirror-state'

import { NOTE_UNTITLED } from './constants'

/** What every link to a note in one editor shares. */
type NoteLinksState = {
  /** Where the `#` that opened the notes menu (NoteMenu.tsx) is in the document; `null` while it is closed. */
  menuAt: number | null
  /** Today's titles of the linked notes, by id. A note not in it shows the title it had when it was linked. */
  titles: Map<string, string>
}

/**
 * `#` at the start of a word opens the notes menu, except in code. The `#` itself is typed as usual, so `# ` still makes
 * a heading. Not a BlockNote input rule: those also run in `code` text, and not when the `#` replaces selected text.
 */
export const NoteLinks = createExtension(
  ({ options }: ExtensionOptions<{ menu: boolean; noteUrl: (id: string) => string }>) => {
    const store = createStore<NoteLinksState>({ menuAt: null, titles: new Map() })
    const openMenu = new Plugin({
      props: {
        handleTextInput: (view, _from, _to, text, insert) => {
          if (text !== '#') return false
          const tr = insert()
          const menuAt = tr.selection.from - 1
          const { nodeAfter: hash, nodeBefore: before, parent } = tr.doc.resolve(menuAt)
          if (
            parent.type.spec.code ||
            hash?.marks.some(({ type }) => type.spec.code) ||
            (before?.isText && !/[\s([{"']$/.test(before.text!))
          ) {
            return false
          }
          view.dispatch(tr)
          store.setState((state) => ({ ...state, menuAt }))
          return true
        },
      },
    })
    return {
      key: 'noteLinks',
      noteUrl: options.noteUrl,
      prosemirrorPlugins: options.menu ? [openMenu] : [],
      store,
    }
  },
)

const config = {
  content: 'none',
  propSchema: { noteId: { default: '' }, title: { default: '' } },
  type: 'noteLink',
} as const

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any style schema
type Props = Pick<ReactCustomInlineContentRenderProps<typeof config, any>, 'editor' | 'inlineContent'>

/** The stored title may be anything: a note can also be saved through the API. */
const shownTitle = ({ titles }: NoteLinksState, { noteId, title }: Props['inlineContent']['props']) =>
  titles.get(noteId) || (typeof title === 'string' && title) || NOTE_UNTITLED

/** Opens in a new tab, as BlockNote's own links do. */
const NoteLinkView = ({ editor, inlineContent: { props } }: Props) => {
  const title = useExtensionState(NoteLinks, {
    editor,
    selector: (state) => shownTitle(state, props),
  })
  return (
    <a
      className="note-link"
      draggable={false}
      href={editor.getExtension(NoteLinks)!.noteUrl(props.noteId)}
      // A double click opens the note once
      onClick={(event) => event.detail > 1 && event.preventDefault()}
      // The focus stays in the text. The editor gets the press as if it were on text, so a selection can start here:
      // browsers start none on a link. Not with Ctrl or a double click, which would select the block or a word
      onMouseDown={(event) => {
        event.preventDefault()
        if (event.detail > 1 || event.ctrlKey || event.metaKey) return
        editor.prosemirrorView.dom.dispatchEvent(new MouseEvent('mousedown', event.nativeEvent))
      }}
      rel="noopener"
      target="_blank"
    >
      <FileTextIcon aria-hidden="true" />
      {title}
    </a>
  )
}

/**
 * A link to another note inside a note's text: `{ type: 'noteLink', props: { noteId, title } }`. `title` is the note's
 * title when it was linked, for readers who may not open that note.
 */
export const NoteLink = createReactInlineContentSpec(config, {
  render: NoteLinkView,
  // Copied into another app: an ordinary link, with its whole address. In a <span>, which BlockNote marks as a noteLink:
  // a marked <a> would be pasted back as BlockNote's own link
  toExternalHTML: ({ editor, inlineContent: { props } }) => {
    const { noteUrl, store } = editor.getExtension(NoteLinks)!
    return (
      <span>
        <a href={new URL(noteUrl(props.noteId), window.location.href).href}>
          {shownTitle(store.state, props)}
        </a>
      </span>
    )
  },
})
