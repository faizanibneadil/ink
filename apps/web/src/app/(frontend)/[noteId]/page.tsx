import { notFound, redirect } from 'next/navigation'
import { getPayload, type Where } from 'payload'

import { NotePage } from '@/components/Frontend/NotePage'
import config from '@payload-config'
import { getSiteSettings } from '@/utilities/getSiteSettings'
import { getGoogleConfig } from '@/utilities/google-oauth'
import { NOTE_ID_PATTERN } from '@/utilities/note-id'

// The logo and the Google secrets are read per request, like on the landing page
export const dynamic = 'force-dynamic'

/**
 * A note, at `/<id>`. The address a note had before, `/<slug>`, leads to it; any other path is a 404. The note itself is
 * loaded in the browser (NotePage), never here: a guest note can only be read with its secret, which lives in the
 * visitor's browser alone, so this only checks that the note exists.
 */
export default async function NoteRoute({ params }: { params: Promise<{ noteId: string }> }) {
  const { noteId } = await params
  const payload = await getPayload({ config })
  const find = async (where: Where) => {
    const { docs } = await payload.find({
      collection: 'notes',
      depth: 0,
      limit: 1,
      overrideAccess: true,
      pagination: false,
      select: {},
      where,
    })
    return docs[0]
  }
  if (!NOTE_ID_PATTERN.test(noteId) || !(await find({ id: { equals: noteId } }))) {
    const old = /^[a-z0-9][a-z0-9_-]{0,99}$/.test(noteId) && (await find({ slug: { equals: noteId } }))
    if (!old) notFound()
    redirect(`/${old.id}`)
  }
  const { logo } = await getSiteSettings()
  return <NotePage googleEnabled={Boolean(getGoogleConfig())} key={noteId} logo={logo} noteId={noteId} />
}
