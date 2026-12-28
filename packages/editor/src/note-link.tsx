'use client'
import { createExtension, createStore, type ExtensionOptions } from '@blocknote/core'
import {
  createReactInlineContentSpec,
  type ReactCustomInlineContentRenderProps,
  useExtensionState,
} from '@blocknote/react'
import { FileTextIcon } from '@phosphor-icons/react'

import { NOTE_UNTITLED } from './constants'

/** What every link to a note in one editor shares. */
type NoteLinksState = {
  /** Where the `#` that opened the notes menu (NoteMenu.tsx) is in the document; `null` while it is closed. */
  menuAt: number | null
  /** Today's titles of the linked notes, by id. A note not in it shows the title it had when it was linked. */
  titles: Map<string, string>
}

/**
 * `#` at the start of a word opens the notes menu, except in code (BlockNote runs no input rules there). The `#` itself
 * is typed as usual, so `# ` still makes a heading.
 */
export const NoteLinks = createExtension(
  ({ options }: ExtensionOptions<{ menu: boolean; noteUrl: (id: string) => string }>) => {
    const store = createStore<NoteLinksState>({ menuAt: null, titles: new Map() })
    return {
      inputRules: options.menu
        ? [
            {
              // \ufffc: what comes before is a link to a note, or another thing that is not text
              find: /(?:^|[\s([{"'\ufffc])#$/,
              replace: ({ match, range }) => {
                store.setState((state) => ({ ...state, menuAt: range.from + match[0].length - 1 }))
                return undefined
              },
            },
          ]
        : [],
      key: 'noteLinks',
      noteUrl: options.noteUrl,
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
