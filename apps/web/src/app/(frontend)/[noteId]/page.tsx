import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { getPayload, type Where } from 'payload'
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

/** The note at `/<id>`, whoever asks. The address a note had before, `/<slug>`, leads to it; any other is a 404. */
const findNote = cache(async (noteId: string) => {
  const payload = await getPayload({ config })
  const find = async (where: Where) => {
    const { docs } = await payload.find({
      collection: 'notes',
      depth: 1,
      limit: 1,
      overrideAccess: true, // only a Public note's title and cover leave the server (generateMetadata)
      pagination: false,
      select: { cover: true, title: true, visibility: true },
      where,
    })
    return docs[0]
  }
  const note = NOTE_ID_PATTERN.test(noteId) && (await find({ id: { equals: noteId } }))
  if (note) return note
  const old =
    /^[a-z0-9][a-z0-9_-]{0,99}$/.test(noteId) && (await find({ slug: { equals: noteId } }))
  if (!old) notFound()
  permanentRedirect(`/${old.id}`)
})

/** Only a Public note may be in search engines, and only its title and cover are told to anyone who asks. */
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const { cover, id, title, visibility } = await findNote((await params).noteId)
  if (visibility !== 'public') {
    return pageMetadata({ index: false, path: `/${id}`, title: 'Note | Ink' })
  }
  return pageMetadata({
    image: (typeof cover === 'object' && cover?.url) || undefined,
    path: `/${id}`,
    title: `${title || NOTE_UNTITLED} | Ink`,
  })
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
