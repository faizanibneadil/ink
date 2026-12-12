'use client'
import { useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'

import type { BlockNoteEditor } from '@blocknote/core'
import {
  ArrowsInLineHorizontalIcon,
  ArrowsOutLineHorizontalIcon,
  TextTIcon,
} from '@phosphor-icons/react'

import { Button } from '@ink/ui/components/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@ink/ui/components/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ink/ui/components/tooltip'

import { NOTE_FONTS } from './editor-fonts'

/** How wide a note's text is: the site's usual column, or a wider one. */
export type NoteWidth = 'default' | 'wide'

/** The block types whose font the toolbar sets, with the menu's label for each. */
const FONT_TARGETS = [
  { label: 'Heading', type: 'heading' },
  { label: 'Paragraph', type: 'paragraph' },
] as const

type FontTarget = (typeof FONT_TARGETS)[number]['type']

/** The radio value for "no font set" (the site's font). */
const DEFAULT_FONT = 'default'

/** The note's editor, whatever its schema (Editor.tsx). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any schema
type AnyEditor = BlockNoteEditor<any, any, any>

type Inline = { content?: Inline[]; styles?: Record<string, unknown>; type: string }
type AnyBlock = { children: AnyBlock[]; content?: unknown; id: string; type: string }

/** The inline content with BlockNote's `font` style set to `font` on every piece of text (cleared for `null`). */
const withFont = (content: Inline[], font: string | null): Inline[] =>
  content.map((inline) => {
    if (inline.type === 'link' && inline.content)
      return { ...inline, content: withFont(inline.content, font) }
    if (inline.type !== 'text') return inline
    const { font: _old, ...styles } = inline.styles ?? {}
    return { ...inline, styles: font === null ? styles : { ...styles, font } }
  })

/** Every block of the note, nested ones included. */
const allBlocks = (blocks: AnyBlock[]): AnyBlock[] =>
  blocks.flatMap((block) => [block, ...allBlocks(block.children)])

/** The fonts used by the text of the note's blocks of `type` (`DEFAULT_FONT` for text without one). */
const fontsOf = (editor: AnyEditor, type: FontTarget) => {
  const fonts = new Set<string>()
  const visit = (content: Inline[]) => {
    for (const inline of content) {
      if (inline.type === 'link' && inline.content) visit(inline.content)
      else if (inline.type === 'text') {
        const font = inline.styles?.font
        fonts.add(typeof font === 'string' ? font : DEFAULT_FONT)
      }
    }
  }
  for (const block of allBlocks(editor.document as AnyBlock[])) {
    if (block.type === type && Array.isArray(block.content)) visit(block.content as Inline[])
  }
  return fonts
}

/**
 * Sets the font of all the note's text in blocks of `type`, with BlockNote's `font` style (editor-fonts.tsx), in one
 * change (one undo step).
 */
const setFontOf = (editor: AnyEditor, type: FontTarget, font: string | null) => {
  editor.transact(() => {
    for (const block of allBlocks(editor.document as AnyBlock[])) {
      if (block.type !== type || !Array.isArray(block.content)) continue
      editor.updateBlock(block.id, { content: withFont(block.content as Inline[], font) } as never)
    }
  })
}

const subscribeNever = () => () => {}

/** One of the toolbar's icon buttons, named by a tooltip. `menu`: it opens the DropdownMenu around it. */
const ToolButton = ({
  active,
  children,
  label,
  menu,
  onClick,
}: {
  active?: boolean
  children: React.ReactNode
  label: string
  menu?: boolean
  onClick?: () => void
}) => {
  const button = (
    <Button
      aria-label={label}
      aria-pressed={active}
      className="text-muted-foreground hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground data-popup-open:bg-muted data-popup-open:text-foreground"
      onClick={onClick}
      size="icon-sm"
      variant="ghost"
    />
  )
  return (
    <Tooltip>
      <TooltipTrigger render={menu ? <DropdownMenuTrigger render={button} /> : button}>
        {children}
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * The floating toolbar at the bottom of the note: the note's width (wide / default) and, while the note can be edited,
 * the fonts of its headings and paragraphs. Icons only; each is named by a tooltip. With `slotId`, drawn into the
 * element with that id (Ink's note panel, Workspace.tsx), so it stays at the bottom of the panel however the note
 * scrolls; without it, drawn right under the editor.
 */
export const NoteToolbar = ({
  editable,
  editor,
  onWidthChange,
  slotId,
  width,
}: {
  editable: boolean
  editor: AnyEditor
  onWidthChange?: (width: NoteWidth) => void
  slotId?: string
  width: NoteWidth
}) => {
  const slot = useSyncExternalStore(
    subscribeNever,
    () => (slotId ? document.getElementById(slotId) : null),
    () => null,
  )
  // The fonts the menu shows as checked: read from the note when the menu opens ('' when the text has mixed fonts)
  const [current, setCurrent] = useState<Record<FontTarget, string>>({ heading: '', paragraph: '' })

  if (slotId && !slot) return null
  if (!onWidthChange && !editable) return null
  const onOpenChange = (open: boolean) => {
    if (!open) return
    const read = (type: FontTarget) => {
      const fonts = fontsOf(editor, type)
      return fonts.size === 1 ? [...fonts][0] : fonts.size === 0 ? DEFAULT_FONT : ''
    }
    setCurrent({ heading: read('heading'), paragraph: read('paragraph') })
  }

  const toolbar = (
    <div
      aria-label="Note toolbar"
      className="pointer-events-auto flex items-center gap-0.5 rounded-lg border border-border bg-popover/95 p-1 text-popover-foreground shadow-md supports-backdrop-filter:backdrop-blur-sm"
      role="toolbar"
    >
      {onWidthChange && (
        <>
          <ToolButton
            active={width === 'wide'}
            label="Wide page"
            onClick={() => onWidthChange('wide')}
          >
            <ArrowsOutLineHorizontalIcon />
          </ToolButton>
          <ToolButton
            active={width === 'default'}
            label="Default width"
            onClick={() => onWidthChange('default')}
          >
            <ArrowsInLineHorizontalIcon />
          </ToolButton>
        </>
      )}
      {editable && (
        <DropdownMenu onOpenChange={onOpenChange}>
          <ToolButton label="Text fonts" menu>
            <TextTIcon />
          </ToolButton>
          <DropdownMenuContent align="center" side="top" sideOffset={8}>
            {FONT_TARGETS.map(({ label, type }) => (
              <DropdownMenuSub key={type}>
                <DropdownMenuSubTrigger>{label}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="min-w-44">
                  <DropdownMenuRadioGroup
                    onValueChange={(font: string) => {
                      setFontOf(editor, type, font === DEFAULT_FONT ? null : font)
                      setCurrent((fonts) => ({ ...fonts, [type]: font }))
                    }}
                    value={current[type]}
                  >
                    <DropdownMenuRadioItem closeOnClick value={DEFAULT_FONT}>
                      Default
                    </DropdownMenuRadioItem>
                    <DropdownMenuSeparator />
                    {NOTE_FONTS.map(({ family, label: fontLabel }) => (
                      <DropdownMenuRadioItem
                        closeOnClick
                        key={family}
                        style={{ fontFamily: family }}
                        value={family}
                      >
                        {fontLabel}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
  return slot ? (
    createPortal(toolbar, slot)
  ) : (
    <div className="note-toolbar-inline flex justify-center py-2">{toolbar}</div>
  )
}
