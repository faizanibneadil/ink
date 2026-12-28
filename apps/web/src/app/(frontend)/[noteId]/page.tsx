import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { getPayload, type Where } from 'payload'

import { NotePage } from '@/components/Frontend/NotePage'
import config from '@payload-config'
import { getSiteSettings } from '@/utilities/getSiteSettings'
import { getGoogleConfig } from '@/utilities/google-oauth'
import { NOTE_ID_PATTERN } from '@/utilities/note-id'

// The logo and the Google secrets are read per request, like on the landing page
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ noteId: string }> }

/** The same for every note, Public ones too: no note may be in search engines, and nothing of it is told here. */
export const metadata: Metadata = { robots: { index: false }, title: 'Note | Ink' }

/** Checks that `/<noteId>` is a note. The address a note had before, `/<slug>`, leads to it; any other is a 404. */
const checkNote = async (noteId: string) => {
  const payload = await getPayload({ config })
  const find = async (where: Where) => {
    const { docs } = await payload.find({
      collection: 'notes',
      depth: 0,
      limit: 1,
      overrideAccess: true, // whoever asks, and only the id is read
      pagination: false,
      select: {},
      where,
    })
    return docs[0]
  }
  if (NOTE_ID_PATTERN.test(noteId) && (await find({ id: { equals: noteId } }))) return
  const old =
    /^[a-z0-9][a-z0-9_-]{0,99}$/.test(noteId) && (await find({ slug: { equals: noteId } }))
  if (!old) notFound()
  permanentRedirect(`/${old.id}`)
}

/**
 * A note, at `/<id>`. The note itself is loaded in the browser (NotePage), never here: a guest note can only be read
 * with its secret, which lives in the visitor's browser alone, so this only checks that the note exists.
 */
export default async function NoteRoute({ params }: Props) {
  const { noteId } = await params
  await checkNote(noteId)
  const { logo } = await getSiteSettings()
  return (
    <NotePage googleEnabled={Boolean(getGoogleConfig())} key={noteId} logo={logo} noteId={noteId} />
  )
}
