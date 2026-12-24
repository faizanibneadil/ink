import { LandingNote } from '@/components/Frontend/LandingNote'
import { SiteHeader } from '@/components/Frontend/SiteHeader'
import { WithAds } from '@/components/Frontend/WithAds'
import type { SiteImage } from '@/utilities/getSiteSettings'

/** The landing page: an empty note in the middle, ready to write in (LandingNote.tsx), and ads (WithAds.tsx). */
export const Landing = ({
  googleEnabled,
  logo,
}: {
  googleEnabled: boolean
  logo: SiteImage | null
}) => (
  <div className="min-h-full overflow-x-clip bg-background leading-[1.6] text-forest dark:text-foreground">
    <SiteHeader googleEnabled={googleEnabled} logo={logo} next="/" />
    <WithAds width={700}>
      <LandingNote />
    </WithAds>
  </div>
)
