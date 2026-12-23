import type { Metadata } from 'next'

import { Landing } from '@/components/Frontend/Landing/Landing'
import { getSiteSettings } from '@/utilities/getSiteSettings'
import { getGoogleConfig } from '@/utilities/google-oauth'

// The logo (the Settings global) and the Google secrets are read per request, not at build time
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  description:
    'Ink is a note editor that runs in your browser. Keep text, checklists, code and tables in one note, with no account needed.',
}

/** The landing page. A visitor writes a note and signs in on it; the workspace is at each note's `/<slug>`. */
export default async function HomePage() {
  const { logo } = await getSiteSettings()
  return <Landing googleEnabled={Boolean(getGoogleConfig())} logo={logo} />
}
