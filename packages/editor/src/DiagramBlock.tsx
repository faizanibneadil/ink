'use client'
import { useEffect, useState } from 'react'

import { createExtension, plainContentToString } from '@blocknote/core'
import {
  createDiagramBlockConfig,
  type DiagramBlockConfig,
  getDiagramDictionary,
  parseDiagramCodeContent,
  parseDiagramCodeElement,
} from '@blocknote/diagram-block'
import {
  createReactBlockSpec,
  PreviewPlaceholder,
  type ReactCustomBlockRenderProps,
  SourceBlockWithPreview,
} from '@blocknote/react'
import { TreeStructureIcon } from '@phosphor-icons/react'
import { PeleError, renderAsync } from 'pele/lazy'

type DiagramProps = ReactCustomBlockRenderProps<DiagramBlockConfig>

type Drawing = {
  /** What is wrong with the source, or that the drawing code could not be loaded (`failed`). */
  error?: string
  failed?: boolean
  /** The last diagram that could be drawn: it stays up while its source is being changed. */
  svg?: string
}

const NOT_LOADED = 'The diagram could not be drawn. Reload the page to try again.'

let drawings = 0

const draw = async (source: string, fontFamily?: string): Promise<Drawing> => {
  if (!source) return {}
  try {
    const { svg } = await renderAsync(source, {
      autoDirection: false, // as written, on a phone too
      fontFamily,
      idPrefix: `note-diagram-${drawings++}`,
      images: false, // a note has no pictures, and one from another site would tell it who reads the note
    })
    return { svg }
  } catch (error) {
    if (error instanceof PeleError) return { error: error.message }
    // The drawing code loads when a diagram first needs it, which fails offline or just after a new version is deployed
    console.error(error)
    return { error: NOT_LOADED, failed: true }
  }
}

const useDrawing = (source: string, editor: DiagramProps['editor']) => {
  const [drawing, setDrawing] = useState<Drawing>({})
  useEffect(() => {
    let stale = false
    const { domElement } = editor
    void draw(source, domElement && getComputedStyle(domElement).fontFamily).then((next) => {
      if (!stale) setDrawing((last) => (next.error ? { ...next, svg: last.svg } : next))
    })
    return () => {
      stale = true
    }
  }, [editor, source])
  return drawing
}

/** A click on a link in a diagram: opens the source while writing, as a click beside it does, or a new tab for a reader. */
const onDiagramClick = (event: React.MouseEvent, editable: boolean) => {
  const link = (event.target as Element).closest('a')
  if (editable) {
    if (link) event.preventDefault()
  } else link?.setAttribute('target', '_blank')
}

const DiagramView = ({ block, contentRef, editor }: DiagramProps) => {
  const source = plainContentToString(block.content).trim()
  const { error, failed, svg } = useDrawing(source, editor)
  const text = getDiagramDictionary(editor).block
  const icon = <TreeStructureIcon />

  return (
    <div
      className="note-diagram"
      // The OK button would take the focus, and lose it as the popup closes: the keyboard then did nothing
      onMouseDown={(event) => {
        if ((event.target as Element).closest('button')) event.preventDefault()
      }}
    >
      <SourceBlockWithPreview
        block={block}
        contentRef={contentRef}
        editor={editor}
        emptySourcePlaceholder={<PreviewPlaceholder icon={icon} text={text.add_source_text} />}
        error={error}
        errorPreview={
          <PreviewPlaceholder
            error
            icon={icon}
            text={failed ? NOT_LOADED : text.preview_error_text}
          />
        }
        preview={
          svg && (
            <div
              aria-label={text.preview_label}
              dangerouslySetInnerHTML={{ __html: svg }}
              onClick={(event) => onDiagramClick(event, editor.isEditable)}
              role="img"
            />
          )
        }
        source={source}
        sourcePlaceholder={text.input_placeholder}
      />
    </div>
  )
}

/** Tab indents the source, as in the code block, instead of nesting the block. */
const tabInSource = createExtension({
  key: 'diagramTab',
  keyboardShortcuts: {
    Tab: ({ editor }) =>
      editor.transact((tr) => {
        if (
          tr.selection.$from.parent.type.name !== 'diagram' ||
          !tr.selection.$from.sameParent(tr.selection.$to)
        )
          return false
        tr.insertText('  ')
        return true
      }),
  },
})

/**
 * BlockNote's diagram block (`@blocknote/diagram-block`): its schema (Mermaid source as the block's text), its parsing
 * of "```mermaid" blocks and its source popup, with the drawing done here. BlockNote's own view takes the whole page
 * down when Pele (the drawing code) cannot be loaded, leaves the note on a click on a diagram's link, and loads
 * pictures from other sites.
 *
 * It does not name a language for the source's colours, as BlockNote's does: the highlighter (CodeBlock.tsx) has no
 * Mermaid and throws, which would also leave every code block below the diagram without colours.
 */
export const createDiagramBlock = createReactBlockSpec(
  createDiagramBlockConfig,
  {
    experimental_keyboard: { enter: 'line-break' },
    meta: { code: true, defining: true, hasPreview: true, isolating: false },
    parse: parseDiagramCodeElement,
    parseContent: parseDiagramCodeContent,
    render: DiagramView,
    // Before the code block, which would take "```mermaid" too
    runsBefore: ['codeBlock'],
    toExternalHTML: ({ contentRef }) => (
      <pre>
        <code className="language-mermaid" data-language="mermaid" ref={contentRef} />
      </pre>
    ),
  },
  [tabInSource],
)
