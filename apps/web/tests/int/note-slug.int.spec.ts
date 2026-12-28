import { describe, expect, it } from 'vitest'

import { NOTE_SLUG_MAX_LENGTH, NOTE_SLUG_SUFFIX_ROOM } from '@/constants'
import { slugifyNote, slugifyText } from '@/utilities/note-slug'

/* Note slugs (src/utilities/note-slug.ts): no database needed. */

describe('slugifyText', () => {
  it('keeps accented letters without their accents', () => {
    expect(slugifyText('Café Crème')).toBe('cafe-creme')
    expect(slugifyText('Ångström naïve façade')).toBe('angstrom-naive-facade')
  })

  it('treats tabs and new lines as spaces and trims separators', () => {
    expect(slugifyText('  Lecture\t1\n\nIntro  ')).toBe('lecture-1-intro')
    expect(slugifyText('--Hello--World--')).toBe('hello-world')
  })

  it('cuts long slugs at a word boundary, leaving room for the dedupe suffix', () => {
    const slug = slugifyText('word '.repeat(40))
    expect(slug.length).toBeLessThanOrEqual(NOTE_SLUG_MAX_LENGTH - NOTE_SLUG_SUFFIX_ROOM)
    expect(slug.endsWith('-')).toBe(false)
    expect(slug).toMatch(/^(word-)*word$/)
  })
})

describe('slugifyNote', () => {
  it('returns undefined when nothing usable is left', () => {
    expect(slugifyNote({ valueToSlugify: '!!!' } as Parameters<typeof slugifyNote>[0])).toBeUndefined()
    expect(slugifyNote({ valueToSlugify: 42 } as Parameters<typeof slugifyNote>[0])).toBeUndefined()
  })
})
