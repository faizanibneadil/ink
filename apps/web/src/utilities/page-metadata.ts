import type { Metadata } from 'next'

/** The picture shown with a shared link (1200 × 630, public/og.png). */
const SHARE_IMAGE = '/og.png'

/**
 * A page's metadata: its title and description, also for shared links (Open Graph), and its one address (canonical).
 * `index: false` keeps it out of search engines. Paths become full addresses with the layout's `metadataBase`.
 */
export const pageMetadata = ({
  description,
  image = SHARE_IMAGE,
  index = true,
  path,
  title,
}: {
  description?: string
  image?: string
  index?: boolean
  path: string
  title: string
}): Metadata => ({
  ...(index ? { alternates: { canonical: path } } : { robots: { index: false } }),
  description,
  openGraph: { description, images: [image], siteName: 'Ink', title, type: 'website', url: path },
  title,
  twitter: { card: 'summary_large_image' },
})
