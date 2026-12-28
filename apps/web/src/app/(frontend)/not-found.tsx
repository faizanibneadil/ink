import Link from 'next/link'

import { SiteHeader } from '@/components/Frontend/SiteHeader'
import { getSiteSettings } from '@/utilities/getSiteSettings'
import { getGoogleConfig } from '@/utilities/google-oauth'

/** The 404 page: an address with no note, e.g. a deleted one. With the header, so the visitor's notes are at hand. */
export default async function NotFound() {
  const { logo } = await getSiteSettings()
  return (
    <div className="min-h-full overflow-x-clip bg-background leading-[1.6] text-forest dark:text-foreground">
      <SiteHeader googleEnabled={Boolean(getGoogleConfig())} logo={logo} next="/" />
      <div className="mx-auto w-full max-w-[748px] px-6 pt-[72px] max-[760px]:px-5 max-[760px]:pt-9">
        <h1 className="font-heading text-4xl font-bold">404</h1>
        <p className="mt-2 text-[#5f6b64] dark:text-muted-foreground">
          This note doesn&apos;t exist or was deleted.
        </p>
        <Link className="mt-4 inline-block underline underline-offset-4" href="/">
          Write a new note
        </Link>
      </div>
    </div>
  )
}
