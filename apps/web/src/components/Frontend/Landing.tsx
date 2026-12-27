import { LandingNote } from '@/components/Frontend/LandingNote'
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
    <LandingNote googleEnabled={googleEnabled} logo={logo} />
  </div>
)
