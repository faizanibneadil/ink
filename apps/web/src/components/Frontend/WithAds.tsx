import type { CSSProperties, ReactNode } from 'react'

import { cn } from '@ink/ui/lib/utils'

/** An ad's place on the page. Empty until the site has an AdSense account; its label is the one Google asks for. */
const Ad = ({ className, height, width }: { className: string; height: number; width: number }) => (
  <aside
    aria-label="Advertisement"
    className={cn('text-[#5f6b64] dark:text-muted-foreground', className)}
  >
    {/* Not text of the page: search engines leave it out of what they show */}
    <div className="flex max-w-full flex-col gap-1.5" data-nosnippet="" style={{ width }}>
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

/** An ad beside the content, where the screen is wide enough for it. */
const sideAd = 'mt-6 hidden self-start min-[1041px]:block'

/**
 * A page's content, at most `width` px wide, with ads on both sides. Narrower than 1041px there is no room at the sides:
 * one ad above the content instead, seen however long the content is.
 *
 * Google's rules for sticky ads (support.google.com/adsense/answer/10734935): only one on screen, never one on each
 * side, on desktop only, always seen whole and never covered. So only the right ad is sticky (the sidebar opens over
 * the left one), on screens tall enough for it.
 */
export const WithAds = ({ children, width }: { children: ReactNode; width: number }) => (
  <div
    className="grid flex-1 grid-cols-[minmax(0,var(--content-width))] justify-center gap-x-12 px-6 pb-6 max-[760px]:px-5 min-[1041px]:grid-cols-[minmax(160px,1fr)_minmax(0,var(--content-width))_minmax(160px,1fr)]"
    style={{ '--content-width': `${width}px` } as CSSProperties}
  >
    <Ad className={cn(sideAd, 'justify-self-start')} height={600} width={160} />
    <div className="min-w-0">
      <Ad className="flex justify-center pt-6 min-[1041px]:hidden" height={100} width={320} />
      {children}
    </div>
    <Ad
      className={cn(sideAd, 'top-6 justify-self-end [@media(min-height:670px)]:sticky')}
      height={600}
      width={160}
    />
  </div>
)
