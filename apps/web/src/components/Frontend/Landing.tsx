import { LandingInfo } from '@/components/Frontend/LandingInfo'
import { LandingNote } from '@/components/Frontend/LandingNote'
import { SiteFooter } from '@/components/Frontend/SiteFooter'
import type { SiteImage } from '@/utilities/getSiteSettings'

/** The landing page: an empty note ready to write in (LandingNote.tsx), text about Ink under it, and ads (WithAds.tsx). */
export const Landing = ({
  googleEnabled,
  logo,
}: {
  googleEnabled: boolean
  logo: SiteImage | null
}) => (
  <div className="min-h-full overflow-x-clip bg-background leading-[1.6] text-forest dark:text-foreground">
    {/* The page starts with an empty note: its name, for screen readers and search engines */}
    <h1 className="sr-only">Ink, a free online notepad</h1>
    <LandingNote googleEnabled={googleEnabled} logo={logo}>
      <LandingInfo />
    </LandingNote>
    <SiteFooter />
  </div>
)
