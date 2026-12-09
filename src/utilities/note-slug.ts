import { type Slugify, slugify } from 'payload/shared'

import { NOTE_SLUG_MAX_LENGTH, NOTE_SLUG_SUFFIX_ROOM } from '@/constants'

/** Longest slug before Payload's dedupe suffix. */
const BASE_MAX_LENGTH = NOTE_SLUG_MAX_LENGTH - NOTE_SLUG_SUFFIX_ROOM

/**
 * Makes a slug from text with Payload's own rules (English letters, numbers, `-` and `_`),
 * at most {@link BASE_MAX_LENGTH} characters, cut at a word boundary when possible.
 */
export const slugifyText = (text: string): string => {
  const normalized = text
    // "Café" -> "Cafe" instead of dropping the letter (NFKD splits off the accents: combining marks U+0300–U+036F)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    // tabs / new lines count as spaces
    .replace(/\s+/g, ' ')
  let slug = (slugify(normalized) ?? '').replace(/-{2,}/g, '-').replace(/^[-_]+|[-_]+$/g, '')

  if (slug.length > BASE_MAX_LENGTH) {
    const cut = slug.slice(0, BASE_MAX_LENGTH)
    const lastDash = cut.lastIndexOf('-')
    // Keep whole words, unless that would throw away most of the slug
    slug = (lastDash >= BASE_MAX_LENGTH / 2 ? cut.slice(0, lastDash) : cut).replace(/[-_]+$/g, '')
  }
  return slug
}

/**
 * `slugify` for the notes slug field: cleans up a slug typed by hand.
 * Returns `undefined` when nothing usable is left.
 */
export const slugifyNote: Slugify = ({ valueToSlugify }) => {
  const slug = slugifyText(typeof valueToSlugify === 'string' ? valueToSlugify : '')
  return slug || undefined
}

/**
 * A note's slug made from its title (the note's first line of text, see src/utilities/note-title.ts): `slugifyText`
 * of the title, or `note` when nothing usable is left.
 */
export const slugFromTitle = (title: string): string => slugifyText(title) || 'note'
