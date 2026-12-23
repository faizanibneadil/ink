import { LandingNote } from '@/components/Frontend/LandingNote'
import { SiteHeader } from '@/components/Frontend/SiteHeader'
import type { SiteImage } from '@/utilities/getSiteSettings'
import { cn } from '@ink/ui/lib/utils'

/** An ad's place on the page. Empty until the site has an AdSense account; its label is the one Google asks for. */
const Ad = ({ className, height, width }: { className: string; height: number; width: number }) => (
  <aside
    aria-label="Advertisement"
    className={cn('text-[#5f6b64] dark:text-muted-foreground', className)}
  >
    <div className="flex max-w-full flex-col gap-1.5" style={{ width }}>
      <span className="text-xs leading-[1.3]">Advertisements</span>
      <div
        className="flex flex-col items-center justify-center bg-[#f3f5f3] text-sm dark:bg-muted"
        style={{ height }}
      >
        <span>Google ad</span>
        <span>
          {width} × {height}
        </span>
      </div>
    </div>
  </aside>
)

/** An ad beside the note, where the screen is wide enough for it. */
const sideAd = 'mt-6 hidden self-start min-[1041px]:block'

/**
 * The landing page: an empty note in the middle, ready to write in (LandingNote.tsx), with ads on both sides. Narrower
 * than 1041px there is no room at the sides: one ad above the note instead, seen however long the note is.
 *
 * Google's rules for sticky ads (support.google.com/adsense/answer/10734935): only one on screen, never one on each
 * side, on desktop only, always seen whole and never covered. So only the right ad is sticky (the sidebar opens over
 * the left one), on screens tall enough for it.
 */
export const Landing = ({
  googleEnabled,
  logo,
}: {
  googleEnabled: boolean
  logo: SiteImage | null
}) => (
  <div className="min-h-full overflow-x-clip bg-background leading-[1.6] text-forest dark:text-foreground">
    <SiteHeader googleEnabled={googleEnabled} logo={logo} next="/" />
    <div className="grid grid-cols-[minmax(0,700px)] justify-center gap-x-12 px-6 pb-6 max-[760px]:px-5 min-[1041px]:grid-cols-[minmax(160px,1fr)_minmax(0,700px)_minmax(160px,1fr)]">
      <Ad className={cn(sideAd, 'justify-self-start')} height={600} width={160} />
      <div className="min-w-0">
        <Ad className="flex justify-center pt-6 min-[1041px]:hidden" height={100} width={320} />
        <LandingNote />
      </div>
      <Ad
        className={cn(sideAd, 'top-6 justify-self-end [@media(min-height:670px)]:sticky')}
        height={600}
        width={160}
      />
    </div>
  </div>
)
