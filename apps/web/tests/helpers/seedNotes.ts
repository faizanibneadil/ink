import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { getPayload, type Payload, type RequiredDataFromCollectionSlug } from 'payload'

import type { Media, Note } from '../../src/payload-types.js'
import config from '../../src/payload.config.js'

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures')

/** Fixture images in tests/fixtures */
export const FIXTURE_IMAGES = {
  cover: path.join(FIXTURES, 'cover.png'),
  icon: path.join(FIXTURES, 'icon.png'),
} as const

/**
 * Creates notes / media through the local API for one test file and deletes everything it made in `cleanup()`.
 * Same database as the dev server Playwright starts (local D1, .wrangler/state).
 */
export const createNoteSeeder = () => {
  let payload: Payload | undefined
  const media: number[] = []
  const notes: number[] = []

  const getClient = async () => (payload ??= await getPayload({ config }))

  return {
    /** Deletes this record too in `cleanup()` (e.g. a file the page uploaded during a test). */
    adopt(collection: 'media' | 'notes', id: number) {
      ;(collection === 'media' ? media : notes).push(id)
    },
    async cleanup() {
      const client = await getClient()
      for (const id of notes) {
        await client.delete({ collection: 'notes', id, overrideAccess: true }).catch(() => {})
      }
      for (const id of media) {
        await client.delete({ collection: 'media', id, overrideAccess: true }).catch(() => {})
      }
    },
    async media(filePath: string, alt: string): Promise<Media> {
      const doc = await (await getClient()).create({
        collection: 'media',
        data: { alt },
        filePath,
        overrideAccess: true,
      })
      media.push(doc.id)
      return doc
    },
    /**
     * A media row with a type Media no longer accepts (e.g. a text file or an SVG), as left by an upload from before
     * Media was limited to images: a PNG is uploaded, then its stored type is changed in the database directly.
     */
    async legacyMedia(mimeType: string, alt: string): Promise<Media> {
      const client = await getClient()
      const doc = await client.create({ collection: 'media', data: { alt }, filePath: FIXTURE_IMAGES.icon, overrideAccess: true })
      media.push(doc.id)
      await client.db.updateOne({ collection: 'media', data: { mimeType }, id: doc.id })
      return { ...doc, mimeType }
    },
    async note(
      title: string,
      data: { content?: unknown[]; cover?: number; coverPosition?: number; icon?: number; owner?: number; visibility?: Note['visibility'] } = {},
    ): Promise<Note> {
      const doc = await (await getClient()).create({
        collection: 'notes',
        // The slug field cleans up the title (src/utilities/note-slug.ts)
        // Link: anyone can open it at its address, as the tests do
        data: { slug: title, visibility: 'link', ...data } as RequiredDataFromCollectionSlug<'notes'>,
        overrideAccess: true,
      })
      notes.push(doc.id)
      return doc
    },
  }
}
