import config from '@payload-config'
import { getPayload } from 'payload'
import { cache } from 'react'

import { SEARCH_PAGE_SIZE } from '@/constants'
import type { Media } from '@/payload-types'

/** Most words of a search that count, and the most bytes of each: D1 refuses a LIKE pattern over 50 bytes. */
const MAX_WORDS = 8
const MAX_WORD_BYTES = 48

const words = (query: string) =>
  query
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_WORDS)
    .map((word) => {
      let cut = word
      while (new TextEncoder().encode(cut).byteLength > MAX_WORD_BYTES) cut = cut.slice(0, -1)
      return cut
    })

const urlOf = (media: Media | number | null | undefined) =>
  typeof media === 'object' ? (media?.url ?? null) : null

/**
 * One page of the Public notes whose title has every word of `query` (all of them without one), last changed first.
 * One query per request: the search page and its metadata both ask.
 */
export const findPublicNotes = cache(async (query: string, page: number) => {
  const payload = await getPayload({ config })
  const { docs, hasNextPage, totalDocs } = await payload.find({
    collection: 'notes',
    depth: 1,
    limit: SEARCH_PAGE_SIZE,
    overrideAccess: true, // for the cover and icon; the first condition keeps every other note out
    page,
    select: { cover: true, coverPosition: true, icon: true, title: true },
    sort: '-updatedAt',
    where: {
      and: [
        { visibility: { equals: 'public' } },
        ...words(query).map((word) => ({ title: { contains: word } })),
      ],
    },
  })
  return {
    hasNextPage,
    notes: docs.map(({ cover, coverPosition, icon, id, title }) => ({
      cover: urlOf(cover),
      coverPosition,
      icon: urlOf(icon),
      id,
      title: title ?? '',
    })),
    total: totalDocs,
  }
})

/** Every Public note's address and last change, newest first, for the sitemap. */
export const listPublicNotes = async () => {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'notes',
    depth: 0,
    limit: 5000, // shortcut: older notes are only found through /search, split the sitemap when there are more
    overrideAccess: true, // the condition below keeps every other note out
    pagination: false,
    select: { updatedAt: true },
    sort: '-updatedAt',
    where: { visibility: { equals: 'public' } },
  })
  return docs
}

export type PublicNote = Awaited<ReturnType<typeof findPublicNotes>>['notes'][number]
