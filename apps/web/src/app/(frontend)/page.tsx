import { Landing } from '@/components/Frontend/Landing'
import { getSiteSettings } from '@/utilities/getSiteSettings'
import { getGoogleConfig } from '@/utilities/google-oauth'
import { pageMetadata } from '@/utilities/page-metadata'
import { getSiteUrl } from '@/utilities/site-url'

// The logo (the Settings global) and the Google secrets are read per request, not at build time
export const dynamic = 'force-dynamic'

export const metadata = pageMetadata({
  description:
    'Ink is a note editor that runs in your browser. Keep text, checklists, code and tables in one note, with no account needed.',
  path: '/',
  title: 'Ink: free online notepad, no account needed',
})

/** The landing page. A visitor writes a note and signs in on it; each note is also at its `/<id>`. */
export default async function HomePage() {
  const [{ logo }, url] = await Promise.all([getSiteSettings(), getSiteUrl()])
  // The site's name in Google's results (developers.google.com/search/docs/appearance/site-names)
  const site = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Ink', url: `${url}/` }
  return (
    <>
      <script
        dangerouslySetInnerHTML={{ __html: JSON.stringify(site).replace(/</g, '\\u003c') }}
        type="application/ld+json"
      />
      <Landing googleEnabled={Boolean(getGoogleConfig())} logo={logo} />
    </>
  )
}
