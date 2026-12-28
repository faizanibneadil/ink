import { NOTE_TITLE_MAX_LENGTH, NOTE_UNTITLED } from './constants'

/** The plain text of BlockNote inline content: a string, or text, links (whose own content is inline content) and links to notes. */
const plainText = (content: unknown): string => {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .map((item: unknown) => {
      if (!item || typeof item !== 'object') return ''
      const inline = item as {
        content?: unknown
        props?: { title?: unknown }
        text?: unknown
        type?: unknown
      }
      if (typeof inline.text === 'string') return inline.text
      if (inline.type === 'noteLink') {
        return typeof inline.props?.title === 'string' ? inline.props.title : ''
      }
      return plainText(inline.content)
    })
    .join('')
}

/**
 * A note's title: the plain text of its first block, on one line, trimmed and cut to NOTE_TITLE_MAX_LENGTH, or
 * "Untitled" when that is empty (or the first block has no text, like a table or an image).
 */
export const noteTitleFrom = (document: unknown): string => {
  const first = Array.isArray(document)
    ? (document[0] as { content?: unknown } | undefined)
    : undefined
  const text = plainText(first?.content).replace(/\s+/g, ' ').trim()
  if (!text) return NOTE_UNTITLED
  // The server counts UTF-16 code units: cut there, without leaving half of a surrogate pair
  const cut = text.slice(0, NOTE_TITLE_MAX_LENGTH).replace(/[\uD800-\uDBFF]$/, '')
  return cut.trim() || NOTE_UNTITLED
}
