import config from '@payload-config'
import { getPayload } from 'payload'

import { SEARCH_PAGE_SIZE } from '@/constants'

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

/** One page of the Public notes whose title has every word of `query` (all of them without one), last changed first. */
export const findPublicNotes = async (query: string, page: number) => {
  const payload = await getPayload({ config })
  const { docs, hasNextPage, totalDocs } = await payload.find({
    collection: 'notes',
    depth: 0,
    limit: SEARCH_PAGE_SIZE,
    overrideAccess: true, // the first condition keeps every other note out
    page,
    select: { title: true },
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
    notes: docs.map(({ id, title }) => ({ id, title: title ?? '' })),
    total: totalDocs,
  }
}

export type PublicNote = Awaited<ReturnType<typeof findPublicNotes>>['notes'][number]
