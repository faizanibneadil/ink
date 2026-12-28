import type { MetadataRoute } from 'next'

import { getSiteUrl } from '@/utilities/site-url'

// The site's address is only known at run time
export const dynamic = 'force-dynamic'

/** The pages search engines may show: the site's own. Never a note, nor `/search`, which lists notes. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const url = await getSiteUrl()
  return ['/', '/about', '/privacy', '/terms'].map((path) => ({ url: `${url}${path}` }))
}
