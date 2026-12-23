import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import { NotePage } from '@/components/Frontend/NotePage'
import config from '@payload-config'
import { getSiteSettings } from '@/utilities/getSiteSettings'
import { getGoogleConfig } from '@/utilities/google-oauth'

// The logo and the Google secrets are read per request, like on the landing page
export const dynamic = 'force-dynamic'

/**
 * A note, at `/<slug>` (the slug is made from the note's title, see src/collections/notes.ts). A path that is no
 * note's slug is a 404. The note itself is loaded in the browser (NotePage), never here: a guest note can only be read
 * with its secret, which lives in the visitor's browser alone, so this only checks that the slug is taken.
 */
export default async function NoteRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!/^[a-z0-9][a-z0-9_-]{0,99}$/.test(slug)) notFound()
  const payload = await getPayload({ config })
  const { totalDocs } = await payload.count({
    collection: 'notes',
    overrideAccess: true,
    where: { slug: { equals: slug } },
  })
  if (totalDocs === 0) notFound()
  const { logo } = await getSiteSettings()
  return (
    <NotePage googleEnabled={Boolean(getGoogleConfig())} key={slug} logo={logo} slug={slug} />
  )
}
