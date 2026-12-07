import config from '@payload-config'
import { getPayload } from 'payload'

import type { Media } from '@/payload-types'

/** An image set in the Settings global (Payload admin > Globals > Settings), ready to render. */
export type SiteImage = { alt: string; url: string }

const toImage = (media: Media | number | null | undefined): SiteImage | null =>
  typeof media === 'object' && media?.url ? { alt: media.alt, url: media.url } : null

/** The brand images the product manager sets in the Settings global: the site logo and the site icon. */
export const getSiteSettings = async () => {
  const payload = await getPayload({ config })
  const siteSettings = await payload.findGlobal({
    slug: 'settings',
    depth: 1,
    select: {
      icon: true,
      logo: true,
    },
  })

  return {
    icon: toImage(siteSettings?.icon),
    logo: toImage(siteSettings?.logo),
  }
}
