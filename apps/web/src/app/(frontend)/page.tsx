import { Landing } from '@/components/Frontend/Landing'
import { SITE_DESCRIPTION, SITE_TITLE } from '@/constants'
import { getGoogleConfig } from '@/utilities/google-oauth'
import { pageMetadata } from '@/utilities/page-metadata'
import { getSiteUrl } from '@/utilities/site-url'

// The Google secrets are read per request, not at build time
export const dynamic = 'force-dynamic'

export const metadata = pageMetadata({
  description: SITE_DESCRIPTION,
  path: '/',
  title: SITE_TITLE,
})

/** The landing page. A visitor writes a note and signs in on it; each note is also at its `/<id>`. */
export default async function HomePage() {
  const url = await getSiteUrl()
  // The site's name in Google's results (developers.google.com/search/docs/appearance/site-names)
  const site = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Ink', url: `${url}/` }
  return (
    <>
      <script
        dangerouslySetInnerHTML={{ __html: JSON.stringify(site).replace(/</g, '\\u003c') }}
        type="application/ld+json"
      />
      <Landing googleEnabled={Boolean(getGoogleConfig())} />
    </>
  )
}
