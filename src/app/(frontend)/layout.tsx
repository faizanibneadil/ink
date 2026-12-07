import type { Metadata } from 'next'
import React from 'react'

// Preset fonts (self-hosted, no request to Google at build or run time): Geist Mono for text, Instrument Sans for headings
import '@fontsource-variable/geist-mono'
import '@fontsource-variable/instrument-sans'
import './styles.css'

export const metadata: Metadata = {
  title: 'Ink',
}

/*
 * Follows the device's light / dark setting: the shadcn theme reads the `dark` class (styles.css). Runs before the
 * page paints, so a dark device never flashes the light theme.
 */
const colorSchemeScript = `(() => {
  const dark = window.matchMedia('(prefers-color-scheme: dark)')
  const apply = () => document.documentElement.classList.toggle('dark', dark.matches)
  apply()
  dark.addEventListener('change', apply)
})()`

/*
 * Root layout of the website. The Payload admin (`/payload`) and API (`/api`) have their own root layout in
 * src/app/(payload), so nothing of Payload's admin (providers, styles) is loaded here.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The script above sets the `dark` class before React hydrates
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: colorSchemeScript }} />
      </head>
      <body className="antialiased">
        <main>{children}</main>
      </body>
    </html>
  )
}
