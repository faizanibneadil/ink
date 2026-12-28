import type { MetadataRoute } from 'next'

import { getSiteUrl } from '@/utilities/site-url'

// The site's address is only known at run time
export const dynamic = 'force-dynamic'

/**
 * Everything may be crawled: what must stay out of search engines says so itself (`noindex`, utilities/page-metadata.ts
 * and next.config.ts), and a crawler has to open a page to see that. Notes also load their text from `/api`.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  return { rules: { allow: '/', userAgent: '*' }, sitemap: `${await getSiteUrl()}/sitemap.xml` }
}
