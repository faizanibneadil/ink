import config from '@payload-config'
import { getPayload } from 'payload'
import { cache } from 'react'

import type { Media } from '@/payload-types'

/** An image set in the Settings global (Payload admin > Globals > Settings), ready to render. */
export type SiteImage = { alt: string; url: string }

const toImage = (media: Media | number | null | undefined): SiteImage | null =>
  typeof media === 'object' && media?.url ? { alt: media.alt, url: media.url } : null

/**
 * The brand images the product manager sets in the Settings global: the site logo and the site icon.
 * One query per request, however many components ask (the website's brand, the admin's Logo and Icon).
 */
export const getSiteSettings = cache(async () => {
  const payload = await getPayload({ config })
  const siteSettings = await payload.findGlobal({
    slug: 'settings',
    depth: 1,
    overrideAccess: true, // the images' list is for admins (src/collections/Media.ts), these two are for everyone
    select: {
      icon: true,
      logo: true,
    },
  })

  return {
    icon: toImage(siteSettings?.icon),
    logo: toImage(siteSettings?.logo),
  }
})
