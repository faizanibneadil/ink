'use client'
import { useEffect, useRef, useState } from 'react'

import { useBlockNoteEditor, useExtension, useExtensionState } from '@blocknote/react'
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual'

import { Button } from '@ink/ui/components/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@ink/ui/components/combobox'

import { type InkNoteListItem, type NoteLinkSource, titleMatches } from './client'
import { NoteLinks } from './note-link'

type FindNotes = NonNullable<NoteLinkSource['findNotes']>

/** How long after the last key a search is sent (ms). */
const SEARCH_DELAY = 200

/** Height of one note in the list (px): `h-8`. */
const ROW_HEIGHT = 32

/** The next page is asked for when this many notes or fewer are left below the ones on screen. */
const ROWS_AHEAD = 10

/** The notes that match `query`, loaded one page at a time (`loadMore`). */
const useFoundNotes = (findNotes: FindNotes, query: string) => {
  const [wanted, setWanted] = useState({ page: 1, query })
  const [found, setFound] = useState<Awaited<ReturnType<FindNotes>>>({ hasMore: false, notes: [] })
  const [status, setStatus] = useState<'failed' | 'loading' | 'ready'>('loading')

  if (wanted.query !== query) {
    setWanted({ page: 1, query })
    setStatus('loading')
  }

  useEffect(() => {
    let stale = false
    const { page, query } = wanted
    const timer = setTimeout(
      () =>
        findNotes(query, page).then(
          ({ hasMore, notes }) => {
            if (stale) return
            setFound((before) => {
              if (page === 1) return { hasMore, notes }
              // A note saved meanwhile moves to the top and pushes another one onto the next page: once is enough
              const ids = new Set(before.notes.map(({ id }) => id))
              return { hasMore, notes: [...before.notes, ...notes.filter(({ id }) => !ids.has(id))] }
            })
            setStatus('ready')
          },
          () => !stale && setStatus('failed'),
        ),
      page === 1 && query ? SEARCH_DELAY : 0,
    )
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [findNotes, wanted])

  const load = (page: number) => {
    setWanted({ page, query })
    setStatus('loading')
  }
  return {
    loadMore: () => {
      if (status === 'ready' && found.hasMore) load(wanted.page + 1)
    },
    // Until a search is answered, the notes already here that match it: Enter never picks one that doesn't
    notes:
      wanted.page === 1 && status !== 'ready'
        ? found.notes.filter(({ title }) => titleMatches(title, query))
        : found.notes,
    retry: () => load(wanted.page),
    status,
  }
}

/** The list's rows: only the ones on screen, and a few around them, are in the page (TanStack Virtual). */
const NoteRows = ({
  highlighted,
  notes,
  onNearEnd,
  scrollTo,
}: {
  /** The row Enter picks; -1 when there is none. */
  highlighted: number
  notes: InkNoteListItem[]
  onNearEnd: () => void
  /** The row the arrow keys are on. */
  scrollTo: { index: number } | null
}) => {
  const list = useRef<HTMLDivElement>(null)
  const rows = useVirtualizer({
    count: notes.length,
    estimateSize: () => ROW_HEIGHT,
    getScrollElement: () => list.current,
    overscan: 5,
    // Scrolled away, the highlighted row stays in the page: Enter clicks it
    rangeExtractor: (range) => {
      const shown = defaultRangeExtractor(range)
      if (highlighted < 0 || highlighted >= range.count || shown.includes(highlighted)) return shown
      return [...shown, highlighted].sort((a, b) => a - b)
    },
  })
  const items = rows.getVirtualItems()
  const last = items.at(-1)?.index ?? 0

  useEffect(() => {
    if (last >= notes.length - ROWS_AHEAD) onNearEnd()
  })
  useEffect(() => {
    if (scrollTo) rows.scrollToIndex(scrollTo.index)
  }, [rows, scrollTo])

  return (
    <ComboboxList className="p-0" ref={list}>
      <div className="relative w-full" style={{ height: rows.getTotalSize() }}>
        {items.map(({ index, start }) => {
          const note = notes[index]!
          return (
            <ComboboxItem
              aria-posinset={index + 1}
              aria-setsize={notes.length}
              className="absolute inset-x-1 h-8 w-auto pr-2"
              index={index}
              key={note.id}
              style={{ transform: `translateY(${start}px)` }}
              value={note}
            >
              <span className="truncate">{note.title}</span>
            </ComboboxItem>
          )
        })}
      </div>
    </ComboboxList>
  )
}

const NoteCombobox = ({ at, findNotes }: { at: number; findNotes: FindNotes }) => {
  const editor = useBlockNoteEditor()
  const { store } = useExtension(NoteLinks)
  const [query, setQuery] = useState('')
  const { loadMore, notes, retry, status } = useFoundNotes(findNotes, query)
  const [scrollTo, setScrollTo] = useState<{ index: number } | null>(null)
  const [highlighted, setHighlighted] = useState(-1)
  /** Enter was pressed before the search was answered: its first note is picked when it arrives. */
  const [pickFirst, setPickFirst] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const close = () => store.setState((state) => ({ ...state, menuAt: null }))

  /** Types `text` after the `#`, as the keyboard would: a space makes the `#` a heading. */
  const type = (text: string) => {
    const view = editor.prosemirrorView
    const insert = () => view.state.tr.insertText(text, at + 1)
    if (!view.someProp('handleTextInput', (handle) => handle(view, at + 1, at + 1, text, insert))) {
      view.dispatch(insert())
    }
  }

  const pick = (note: InkNoteListItem) => {
    store.setState(({ titles }) => ({ menuAt: null, titles: new Map(titles).set(note.id, note.title) }))
    editor.focus()
    // The ones of the #: typing goes on in the same bold, colour or font
    const styles = editor.getActiveStyles()
    // One change, so one undo step
    editor.transact((tr) => {
      tr.delete(at, at + 1)
      editor.insertInlineContent([
        { props: { noteId: note.id, title: note.title }, type: 'noteLink' },
        { styles, text: ' ', type: 'text' },
      ] as never)
    })
  }

  useEffect(() => {
    if (pickFirst && status === 'ready' && notes[0]) pick(notes[0])
  })

  return (
    <Combobox
      // Also before anything is searched for: Base UI's root takes 'always', only its type doesn't say so
      autoHighlight={'always' as never}
      filter={null}
      inputValue={query}
      itemToStringLabel={(note: InkNoteListItem) => note.title}
      items={notes}
      onInputValueChange={(value, { reason }) => {
        if (reason !== 'input-change') return
        if (query === '' && (value === ' ' || value === '#')) {
          // `# ` and `## ` are headings, not searches
          close()
          editor.focus()
          type(value)
          return
        }
        setQuery(value)
        setPickFirst(false)
        setScrollTo({ index: 0 })
      }}
      onItemHighlighted={(_note, { index, reason }) => {
        setHighlighted(index)
        if (reason === 'keyboard' && index >= 0) setScrollTo({ index })
      }}
      onOpenChange={(open, { reason }) => {
        if (open || reason === 'item-press') return
        close()
        // Nothing picked: what was typed is text, as in the / menu
        if (query) type(query)
        if (reason !== 'outside-press' && reason !== 'focus-out') editor.focus()
      }}
      onValueChange={(note: InkNoteListItem | null) => note && pick(note)}
      open
      value={null}
      virtualized
    >
      <ComboboxContent
        align="start"
        anchor={{
          contextElement: editor.prosemirrorView.dom,
          getBoundingClientRect: () => {
            const { bottom, left, top } = editor.prosemirrorView.coordsAtPos(at)
            return new DOMRect(left, top, 0, bottom - top)
          },
        }}
        className="w-72"
        finalFocus={false}
      >
        <ComboboxInput
          aria-label="Search your notes"
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && status === 'loading' && !notes.length) {
              event.preventBaseUIHandler()
              setPickFirst(true)
            }
            if (event.key !== 'Backspace' || query) return
            event.preventDefault()
            close()
            editor.focus()
            editor.transact((tr) => tr.delete(at, at + 1))
          }}
          placeholder="Search your notes..."
          ref={input}
          showTrigger={false}
        />
        <ComboboxEmpty>
          {status === 'ready' && (query ? 'No notes found.' : 'No other notes yet.')}
          {status === 'loading' && 'Loading your notes...'}
        </ComboboxEmpty>
        <NoteRows highlighted={highlighted} notes={notes} onNearEnd={loadMore} scrollTo={scrollTo} />
        {status === 'failed' && (
          <div className="flex items-center justify-between px-3 py-1 text-sm" role="alert">
            Couldn&apos;t load your notes.
            <Button
              className="text-popover-foreground underline"
              onClick={() => {
                input.current?.focus()
                setPickFirst(false)
                retry()
              }}
              size="xs"
              variant="link"
            >
              Try again
            </Button>
          </div>
        )}
      </ComboboxContent>
    </Combobox>
  )
}

/** The menu that `#` opens in a note: a search box over the visitor's other notes; the one picked becomes a link. */
export const NoteMenu = ({ findNotes }: { findNotes: FindNotes }) => {
  const at = useExtensionState(NoteLinks, { selector: ({ menuAt }) => menuAt })
  return at === null ? null : <NoteCombobox at={at} findNotes={findNotes} key={at} />
}
