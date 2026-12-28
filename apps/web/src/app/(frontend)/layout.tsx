import type { Metadata, Viewport } from 'next'
import React from 'react'

// Preset fonts (self-hosted, no request to Google at build or run time): IBM Plex Sans for text, Source Sans 3 for
// headings, Geist Mono for code
import '@fontsource-variable/geist-mono'
import '@fontsource-variable/ibm-plex-sans'
import '@fontsource-variable/source-sans-3'
import './styles.css'

import { SessionProvider } from '@/components/Frontend/SessionProvider'
import { THEME_STORAGE_KEY } from '@/constants'
import { getSiteSettings } from '@/utilities/getSiteSettings'
import { getSiteUrl } from '@/utilities/site-url'

/** What every page shares: the address its paths belong to, and the site icon from the Settings global. */
export const generateMetadata = async (): Promise<Metadata> => {
  const [{ icon }, url] = await Promise.all([getSiteSettings(), getSiteUrl()])
  return { icons: icon?.url ?? '/favicon.ico', metadataBase: new URL(url), title: 'Ink' }
}

// `resizes-content`: on phones the on-screen keyboard shrinks the page, so the note editor's menus stay above it
export const viewport: Viewport = {
  initialScale: 1,
  interactiveWidget: 'resizes-content',
  width: 'device-width',
}

/*
 * The theme: the one picked with the header's toggle (ThemeToggle, saved under THEME_STORAGE_KEY), otherwise the
 * device's light / dark setting, which it then keeps following. The shadcn theme reads the `dark` class (styles.css).
 * Runs before the page paints, so a dark page never flashes the light theme.
 */
const colorSchemeScript = `(() => {
  const dark = window.matchMedia('(prefers-color-scheme: dark)')
  const saved = () => {
    try {
      return localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})
    } catch {
      return null
    }
  }
  const apply = () => {
    const theme = saved()
    document.documentElement.classList.toggle('dark', theme ? theme === 'dark' : dark.matches)
  }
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
        <main>
          <SessionProvider>{children}</SessionProvider>
        </main>
      </body>
    </html>
  )
}
