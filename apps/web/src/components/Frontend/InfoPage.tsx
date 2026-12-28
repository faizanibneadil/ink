import type { ReactNode } from 'react'

import { SiteFooter } from '@/components/Frontend/SiteFooter'
import { SiteHeader } from '@/components/Frontend/SiteHeader'
import { getSiteSettings } from '@/utilities/getSiteSettings'
import { getGoogleConfig } from '@/utilities/google-oauth'

/** A page of text about the site, at `path`: About, Privacy, Terms. */
export const InfoPage = async ({
  children,
  path,
  title,
}: {
  children: ReactNode
  path: string
  title: string
}) => {
  const { logo } = await getSiteSettings()
  return (
    <div className="flex min-h-full flex-col overflow-x-clip bg-background leading-[1.6] text-forest dark:text-foreground">
      <SiteHeader googleEnabled={Boolean(getGoogleConfig())} logo={logo} next={path} />
      <article className="mx-auto w-full max-w-[748px] flex-1 px-6 pt-[72px] pb-14 max-[760px]:px-5 max-[760px]:pt-9 [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-9 [&_h2]:mb-2 [&_h2]:font-heading [&_h2]:text-2xl [&_h2]:font-bold [&_li]:mt-2 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        <h1 className="font-heading text-[clamp(34px,3.4vw,46px)] leading-[1.1] font-bold tracking-[-0.02em]">
          {title}
        </h1>
        {children}
      </article>
      <SiteFooter />
    </div>
  )
}
