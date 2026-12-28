import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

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

/** Checks that `/<noteId>` is a note, whoever asks; any other address is a 404. */
const checkNote = async (noteId: string) => {
  if (!NOTE_ID_PATTERN.test(noteId)) notFound()
  const payload = await getPayload({ config })
  const { totalDocs } = await payload.count({
    collection: 'notes',
    overrideAccess: true, // only whether it exists is read
    where: { id: { equals: noteId } },
  })
  if (!totalDocs) notFound()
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
