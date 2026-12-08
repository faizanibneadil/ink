'use client'
import { createCodeBlockSpec, plainContentToString } from '@blocknote/core'
import { SyntaxHighlightingExtension } from '@blocknote/core/extensions'
import { createReactBlockSpec } from '@blocknote/react'

import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
} from '@/components/ui/code-block'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'

/**
 * The languages the code block offers, keyed by Shiki language id (Shiki's web bundle, loaded in
 * createHighlighter). The aliases are what "```" plus a name accepts, e.g. "```ts ".
 */
const SUPPORTED_LANGUAGES = {
  text: { name: 'Plain text', aliases: ['txt', 'plaintext'] },
  shellscript: { name: 'Bash', aliases: ['bash', 'sh', 'shell', 'zsh'] },
  c: { name: 'C' },
  cpp: { name: 'C++', aliases: ['c++'] },
  css: { name: 'CSS' },
  graphql: { name: 'GraphQL', aliases: ['gql'] },
  html: { name: 'HTML' },
  java: { name: 'Java' },
  javascript: { name: 'JavaScript', aliases: ['js'] },
  json: { name: 'JSON' },
  jsx: { name: 'JSX' },
  markdown: { name: 'Markdown', aliases: ['md'] },
  php: { name: 'PHP' },
  python: { name: 'Python', aliases: ['py'] },
  scss: { name: 'SCSS' },
  sql: { name: 'SQL' },
  tsx: { name: 'TSX' },
  typescript: { name: 'TypeScript', aliases: ['ts'] },
  xml: { name: 'XML' },
  yaml: { name: 'YAML', aliases: ['yml'] },
}

/**
 * BlockNote's own code block: its schema, "```" shortcut, Tab / Enter keys and HTML parsing. Only its look is
 * replaced below.
 */
const baseCodeBlock = createCodeBlockSpec({
  defaultLanguage: 'text',
  supportedLanguages: SUPPORTED_LANGUAGES,
})

/**
 * The note editor's code block, drawn with shadcn's Code Block (src/components/ui/code-block.tsx): a bordered card
 * with the language picker and a copy button above the code. The code itself stays BlockNote's editable content
 * (contentRef); the colours come from SyntaxHighlightingExtension, in the site's light or dark theme (styles.css).
 */
export const createShadcnCodeBlock = createReactBlockSpec(
  baseCodeBlock.config,
  {
    meta: baseCodeBlock.implementation.meta,
    parse: baseCodeBlock.implementation.parse,
    parseContent: baseCodeBlock.implementation.parseContent,
    render: ({ block, contentRef, editor }) => (
      <CodeBlock className="note-code-block">
        <CodeBlockHeader contentEditable={false}>
          <NativeSelect
            aria-label="Language"
            disabled={!editor.isEditable}
            onChange={(event) =>
              editor.updateBlock(block, { props: { language: event.target.value } })
            }
            size="sm"
            value={block.props.language}
          >
            {Object.entries(SUPPORTED_LANGUAGES).map(([id, { name }]) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <CodeBlockActions>
            <CodeBlockCopyButton value={plainContentToString(block.content)} />
          </CodeBlockActions>
        </CodeBlockHeader>
        <CodeBlockContent codeRef={contentRef} />
      </CodeBlock>
    ),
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
