import type { MetadataRoute } from 'next'

import { listPublicNotes } from '@/utilities/public-notes'
import { getSiteUrl } from '@/utilities/site-url'

// Notes become Public and stop being so at any time
export const dynamic = 'force-dynamic'

/** The pages search engines may show: the site's own, and the Public notes. Never a Link or Private note. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [url, notes] = await Promise.all([getSiteUrl(), listPublicNotes()])
  return [
    ...['/', '/about', '/privacy', '/terms'].map((path) => ({ url: `${url}${path}` })),
    ...(notes.length > 0 ? [{ url: `${url}/search` }] : []),
    ...notes.map(({ id, updatedAt }) => ({ lastModified: updatedAt, url: `${url}/${id}` })),
  ]
}
