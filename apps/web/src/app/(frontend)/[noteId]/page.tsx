import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import { cache } from 'react'

import { NotePage } from '@/components/Frontend/NotePage'
import { NOTE_UNTITLED } from '@/constants'
import config from '@payload-config'
import { getSiteSettings } from '@/utilities/getSiteSettings'
import { getGoogleConfig } from '@/utilities/google-oauth'
import { NOTE_ID_PATTERN } from '@/utilities/note-id'
import { pageMetadata } from '@/utilities/page-metadata'

// The logo and the Google secrets are read per request, like on the landing page
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ noteId: string }> }

/** The note at `/<id>`, whoever asks; any other address is a 404. */
const findNote = cache(async (noteId: string) => {
  if (!NOTE_ID_PATTERN.test(noteId)) notFound()
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'notes',
    depth: 0,
    limit: 1,
    overrideAccess: true, // only a Public note's title leaves the server (generateMetadata)
    pagination: false,
    select: { title: true, visibility: true },
    where: { id: { equals: noteId } },
  })
  return docs[0] ?? notFound()
})

/** Only a Public note may be in search engines, and only its title is told to anyone who asks. */
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const { id, title, visibility } = await findNote((await params).noteId)
  if (visibility !== 'public') {
    return pageMetadata({ index: false, path: `/${id}`, title: 'Note | Ink' })
  }
  return pageMetadata({ path: `/${id}`, title: `${title || NOTE_UNTITLED} | Ink` })
}

/**
 * A note, at `/<id>`. The note itself is loaded in the browser (NotePage), never here: a guest note can only be read
 * with its secret, which lives in the visitor's browser alone, so this only checks that the note exists.
 */
export default async function NoteRoute({ params }: Props) {
  const { noteId } = await params
  await findNote(noteId)
  const { logo } = await getSiteSettings()
  return (
    <NotePage googleEnabled={Boolean(getGoogleConfig())} key={noteId} logo={logo} noteId={noteId} />
  )
}
