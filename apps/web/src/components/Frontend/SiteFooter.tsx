import type { ReactNode } from 'react'

import Link from 'next/link'

export const footerLink = 'flex min-h-11 items-center hover:underline'

/** The footer, with the links to the site's own pages; `children` stand after them. */
export const SiteFooter = ({ children }: { children?: ReactNode }) => (
  <footer className="mx-auto flex w-full max-w-[748px] flex-wrap items-center justify-between gap-x-8 px-6 pb-7 text-[#5f6b64] max-[760px]:px-5 dark:text-muted-foreground">
    <span>Ink, powered by DevSlix</span>
    <nav aria-label="About Ink" className="flex flex-wrap gap-x-6">
      <Link className={footerLink} href="/about">
        About
      </Link>
      <Link className={footerLink} href="/privacy">
        Privacy
      </Link>
      <Link className={footerLink} href="/terms">
        Terms
      </Link>
      {children}
    </nav>
  </footer>
)
