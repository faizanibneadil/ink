'use client'
import { type ReactNode, useState } from 'react'

import { MagnifyingGlassIcon } from '@phosphor-icons/react'
import Link from 'next/link'

import { GoogleSignIn } from '@/components/Frontend/GoogleSignIn'
import { useSession } from '@/components/Frontend/SessionProvider'
import { SiteSidebar } from '@/components/Frontend/SiteSidebar'
import { ThemeToggle } from '@/components/Frontend/ThemeToggle'
import type { SiteImage } from '@/utilities/getSiteSettings'
import { logout } from '@/utilities/notes-api'
import { cn } from '@ink/ui/lib/utils'

const focusRing =
  'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700'

const accountButton = cn(
  'inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap',
  focusRing,
)
const signInButton = cn(
  accountButton,
  'border border-[#c4c9c6] bg-white text-[#1f1f1f] hover:bg-neutral-50 [&_svg]:size-4',
)

/** The header's right side: signing in, or only "Log out". Google's button needs its secrets; without them, /login. */
const Account = ({ googleEnabled, next }: { googleEnabled: boolean; next: string }) => {
  const { loading, user } = useSession()
  const [loggingOut, setLoggingOut] = useState(false)

  if (loading) return null
  if (user) {
    return (
      <button
        className={cn(accountButton, 'cursor-pointer hover:underline')}
        disabled={loggingOut}
        onClick={async () => {
          setLoggingOut(true)
          await logout().catch(() => {})
          window.location.reload()
        }}
        type="button"
      >
        Log out
      </button>
    )
  }
  return googleEnabled ? (
    <GoogleSignIn className={signInButton} next={next}>
      <span>
        Sign in<span className="max-[389px]:hidden"> with Google</span>
      </span>
    </GoogleSignIn>
  ) : (
    <Link className={signInButton} href={`/login?${new URLSearchParams({ next })}`}>
      Sign in
    </Link>
  )
}

/**
 * The header of every page of the site: the sidebar's button, Ink, the search of Public notes, signing in and the theme. `next`
 * is the page's own address, where signing in comes back to; `children` stand before signing in (a note's Share).
 */
export const SiteHeader = ({
  children,
  googleEnabled,
  logo,
  next,
  query = '',
}: {
  children?: ReactNode
  googleEnabled: boolean
  logo: SiteImage | null
  next: string
  query?: string
}) => {
  const brand = (
    <Link
      aria-label="Ink, home"
      className={cn(
        'rounded-md font-heading text-[28px] leading-[44px] font-bold tracking-[-0.02em]',
        focusRing,
      )}
      href="/"
    >
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- an uploaded file of any size; next/image needs its size
        <img alt={logo.alt} className="h-8 w-auto max-w-40 object-contain" src={logo.url} />
      ) : (
        'Ink'
      )}
    </Link>
  )
  return (
    <header className="grid min-h-[68px] grid-cols-[1fr_minmax(0,440px)_1fr] items-center gap-x-6 gap-y-3 px-6 py-3 max-[760px]:grid-cols-[1fr_auto] max-[760px]:gap-x-3 max-[760px]:px-5">
      <div className="flex items-center gap-1 justify-self-start">
        <SiteSidebar brand={brand} />
        {brand}
      </div>
      {/* A plain form: it works before the page's scripts have loaded, and leaving the page saves the open note */}
      <form
        action="/search"
        className="flex items-center rounded-[12px] bg-[#f3f5f3] pl-4 focus-within:outline-2 focus-within:outline-green-700 max-[760px]:col-span-full max-[760px]:row-start-2 dark:bg-muted"
        role="search"
      >
        <input
          aria-label="Search public notes"
          className="h-[42px] min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#5f6b64] dark:placeholder:text-muted-foreground"
          defaultValue={query}
          // The next search shows its own words, also when the browser keeps this page
          key={query}
          maxLength={200}
          name="q"
          placeholder="Search public notes"
          type="search"
        />
        <button
          aria-label="Search"
          className={cn(
            'grid h-[42px] w-12 shrink-0 cursor-pointer place-items-center rounded-[12px] text-green-800 dark:text-green-500',
            focusRing,
          )}
          type="submit"
        >
          <MagnifyingGlassIcon className="size-5" weight="bold" />
        </button>
      </form>
      <div className="flex min-h-11 items-center gap-2 justify-self-end max-[760px]:gap-1">
        {children}
        <Account googleEnabled={googleEnabled} next={next} />
        <ThemeToggle
          className={cn(
            'grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-[#5f6b64] hover:text-forest dark:text-muted-foreground dark:hover:text-foreground [&_svg]:size-5',
            focusRing,
          )}
        />
      </div>
    </header>
  )
}
