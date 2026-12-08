'use client'
import { useState } from 'react'

import { createCodeBlockSpec, plainContentToString } from '@blocknote/core'
import { SyntaxHighlightingExtension } from '@blocknote/core/extensions'
import { createReactBlockSpec, type ReactCustomBlockRenderProps } from '@blocknote/react'
import { CodeIcon, DownloadSimpleIcon, TextAlignLeftIcon } from '@phosphor-icons/react'

import { Button } from '@/components/ui/button'
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from '@/components/ui/code-block'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from '@/components/ui/combobox'

/**
 * The languages the code block offers, keyed by Shiki language id (Shiki's web bundle, loaded in
 * createHighlighter). The aliases are what "```" plus a name accepts, e.g. "```ts "; `extension` names the
 * downloaded file.
 */
const SUPPORTED_LANGUAGES = {
  text: { name: 'Plain text', aliases: ['txt', 'plaintext'], extension: 'txt' },
  shellscript: { name: 'Bash', aliases: ['bash', 'sh', 'shell', 'zsh'], extension: 'sh' },
  c: { name: 'C', extension: 'c' },
  cpp: { name: 'C++', aliases: ['c++'], extension: 'cpp' },
  css: { name: 'CSS', extension: 'css' },
  graphql: { name: 'GraphQL', aliases: ['gql'], extension: 'graphql' },
  html: { name: 'HTML', extension: 'html' },
  java: { name: 'Java', extension: 'java' },
  javascript: { name: 'JavaScript', aliases: ['js'], extension: 'js' },
  json: { name: 'JSON', extension: 'json' },
  jsx: { name: 'JSX', extension: 'jsx' },
  markdown: { name: 'Markdown', aliases: ['md'], extension: 'md' },
  php: { name: 'PHP', extension: 'php' },
  python: { name: 'Python', aliases: ['py'], extension: 'py' },
  scss: { name: 'SCSS', extension: 'scss' },
  sql: { name: 'SQL', extension: 'sql' },
  tsx: { name: 'TSX', extension: 'tsx' },
  typescript: { name: 'TypeScript', aliases: ['ts'], extension: 'ts' },
  xml: { name: 'XML', extension: 'xml' },
  yaml: { name: 'YAML', aliases: ['yml'], extension: 'yaml' },
}
type LanguageId = keyof typeof SUPPORTED_LANGUAGES

const languageOf = (id: string) => SUPPORTED_LANGUAGES[id as LanguageId] ?? SUPPORTED_LANGUAGES.text

/* The language picker's options, searchable by name */
type LanguageItem = { label: string; value: string }
const LANGUAGE_ITEMS: LanguageItem[] = Object.entries(SUPPORTED_LANGUAGES).map(
  ([value, { name }]) => ({
    label: name,
    value,
  }),
)

/**
 * BlockNote's own code block: its schema, "```" shortcut, Tab / Enter keys and HTML parsing. Only its look is
 * replaced below.
 */
const baseCodeBlock = createCodeBlockSpec({
  defaultLanguage: 'text',
  supportedLanguages: SUPPORTED_LANGUAGES,
})

const downloadCode = (code: string, language: string) => {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/plain' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `code.${languageOf(language).extension}`
  link.click()
  URL.revokeObjectURL(url)
}

type CodeBlockViewProps = ReactCustomBlockRenderProps<typeof baseCodeBlock.config>

/**
 * shadcn's Code Block (src/components/ui/code-block.tsx) around BlockNote's editable code: the language (a searchable
 * combobox to change it) as the title, wrap / download / copy buttons, and line numbers. Only the title and buttons are React's;
 * BlockNote fills the <code> (contentRef).
 */
const CodeBlockView = ({ block, contentRef, editor }: CodeBlockViewProps) => {
  const [wrap, setWrap] = useState(false)
  const code = plainContentToString(block.content)
  const language = block.props.language
  const lineCount = code.split('\n').length

  const title = (
    <>
      <CodeIcon className="size-4" />
      {languageOf(language).name}
    </>
  )

  return (
    <CodeBlock className="note-code-block">
      <CodeBlockHeader contentEditable={false}>
        <CodeBlockTitle>
          {editor.isEditable ? (
            // shadcn's Combobox: the title opens a popup with a search box and the languages
            <Combobox
              autoHighlight
              items={LANGUAGE_ITEMS}
              onValueChange={(item: LanguageItem | null) => {
                if (item) editor.updateBlock(block, { props: { language: item.value } })
              }}
              value={LANGUAGE_ITEMS.find((item) => item.value === language) ?? LANGUAGE_ITEMS[0]}
            >
              <ComboboxTrigger
                aria-label="Change the language"
                className="-mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 outline-none hover:bg-foreground/5 focus-visible:bg-foreground/5 aria-expanded:bg-foreground/5 dark:hover:bg-foreground/10 dark:focus-visible:bg-foreground/10 dark:aria-expanded:bg-foreground/10 [&_svg]:me-0! [&>svg:last-child]:size-3.5!"
              >
                {title}
              </ComboboxTrigger>
              {/* Opaque: the preset's see-through menu let the note show through, most of all once scrolled */}
              <ComboboxContent className="w-52 bg-popover before:hidden">
                <ComboboxInput placeholder="Search language..." showTrigger={false} />
                <ComboboxEmpty>No language found.</ComboboxEmpty>
                <ComboboxList>
                  {(item: LanguageItem) => (
                    <ComboboxItem key={item.value} value={item}>
                      {item.label}
                    </ComboboxItem>
                  )}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          ) : (
            title
          )}
        </CodeBlockTitle>
        <CodeBlockActions>
          <Button
            aria-label="Wrap lines"
            aria-pressed={wrap}
            className="text-muted-foreground aria-pressed:text-foreground"
            onClick={() => setWrap(!wrap)}
            size="icon-xs"
            variant="ghost"
          >
            <TextAlignLeftIcon className="size-3.5" />
          </Button>
          <Button
            aria-label="Download"
            className="text-muted-foreground"
            onClick={() => downloadCode(code, language)}
            size="icon-xs"
            variant="ghost"
          >
            <DownloadSimpleIcon className="size-3.5" />
          </Button>
          <CodeBlockCopyButton className="text-muted-foreground" value={code} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent
        className="flex"
        codeRef={contentRef}
        gutter={
          // Wrapped lines take more than one row each, so the numbers would not line up: none while wrapping
          !wrap && (
            <span
              aria-hidden="true"
              className="sticky -start-4 z-1 -ms-4 flex shrink-0 flex-col bg-muted ps-4 pe-4 text-end text-muted-foreground tabular-nums select-none"
              contentEditable={false}
            >
              {Array.from({ length: lineCount }, (_, index) => (
                <span className="min-w-4" key={index}>
                  {index + 1}
                </span>
              ))}
            </span>
          )
        }
        wrap={wrap}
      />
    </CodeBlock>
  )
}

/**
 * The note editor's code block: BlockNote's code block (baseCodeBlock) drawn with shadcn's Code Block. The colours
 * come from codeHighlightingExtension, in the site's light or dark theme (styles.css).
 */
export const createShadcnCodeBlock = createReactBlockSpec(
  baseCodeBlock.config,
  {
    meta: baseCodeBlock.implementation.meta,
    parse: baseCodeBlock.implementation.parse,
    parseContent: baseCodeBlock.implementation.parseContent,
    render: CodeBlockView,
    // Copy / paste and export: a plain <pre><code>, which is also what `parse` reads back
    toExternalHTML: ({ block, contentRef }) => (
      <pre>
        <code
          className={`language-${block.props.language}`}
          data-language={block.props.language}
          ref={contentRef}
        />
      </pre>
    ),
  },
  baseCodeBlock.extensions ?? [],
)

/**
 * Colours the code block's code with Shiki, in both themes at once (github-light and github-dark, as shadcn's Code
 * Block): each token gets --shiki-light / --shiki-dark, and styles.css picks one by the site's theme.
 * Shiki (and each language) loads the first time a code block needs it, and with the JavaScript regex engine (no WASM).
 */
export const codeHighlightingExtension = SyntaxHighlightingExtension({
  createHighlighter: async () => {
    const [{ createHighlighter }, { createJavaScriptRegexEngine }] = await Promise.all([
      import('shiki/bundle/web'),
      import('shiki/engine/javascript'),
    ])
    return createHighlighter({
      engine: createJavaScriptRegexEngine({ forgiving: true }),
      langs: [],
      themes: ['github-light', 'github-dark'],
    })
  },
})
