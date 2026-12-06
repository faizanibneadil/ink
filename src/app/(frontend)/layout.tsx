import type { Metadata } from 'next'
import React from 'react'

import './styles.css'

export const metadata: Metadata = {
  title: 'Ink',
}

/*
 * Root layout of the website. The Payload admin (`/payload`) and API (`/api`) have their own root layout in
 * src/app/(payload), so nothing of Payload's admin (providers, styles) is loaded here.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <main>{children}</main>
      </body>
    </html>
  )
}
