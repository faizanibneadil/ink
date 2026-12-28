import type { Metadata } from 'next'

/** The picture shown with a shared link (1200 × 630, public/og.png). */
const SHARE_IMAGE = {
  alt: 'Ink, a free online notepad. Write a note, share it with a link. No account, no app to install.',
  height: 630,
  url: '/og.png',
  width: 1200,
}

/**
 * A page's metadata: its title and description, also for shared links (Open Graph), and its one address (canonical).
 * `index: false` keeps it out of search engines; such a page may leave out `path`. Paths become
 * full addresses with the layout's `metadataBase`.
 */
export const pageMetadata = ({
  description,
  index = true,
  path,
  title,
}: {
  description?: string
  title: string
} & ({ index?: true; path: string } | { index: false; path?: string })): Metadata => ({
  ...(index ? { alternates: { canonical: path } } : { robots: { index: false } }),
  description,
  openGraph: {
    description,
    images: [SHARE_IMAGE],
    siteName: 'Ink',
    title,
    type: 'website',
    url: path,
  },
  title,
  twitter: { card: 'summary_large_image' },
})
