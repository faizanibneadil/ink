import type { Metadata } from 'next'
import Link from 'next/link'

import { NoteCard } from '@/components/Frontend/NoteCard'
import { footerLink, SiteFooter } from '@/components/Frontend/SiteFooter'
import { SiteHeader } from '@/components/Frontend/SiteHeader'
import { WithAds } from '@/components/Frontend/WithAds'
import { getSiteSettings } from '@/utilities/getSiteSettings'
import { getGoogleConfig } from '@/utilities/google-oauth'
import { pageMetadata } from '@/utilities/page-metadata'
import { findPublicNotes } from '@/utilities/public-notes'
import { cn } from '@ink/ui/lib/utils'

const pageLink =
  'flex min-h-11 items-center font-medium text-green-800 hover:underline dark:text-green-500'

const column =
  'flex min-h-[620px] flex-col gap-[clamp(28px,3.4vw,48px)] pt-[clamp(36px,4.6vw,68px)] pb-[clamp(72px,9vw,128px)]'

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** What the address asks for: the words searched for, and which page of the results. */
const searchOf = async ({ searchParams }: Props) => {
  const params = await searchParams
  return {
    page: Math.min(1000, Math.max(1, Math.floor(Number(first(params.page))) || 1)),
    query: (first(params.q) ?? '').trim().slice(0, 200),
  }
}

/** Search engines may show the list of all Public notes, not the results for some words (any words make a page). */
export const generateMetadata = async (props: Props): Promise<Metadata> => {
  const { page, query } = await searchOf(props)
  const { notes } = await findPublicNotes(query, page)
  return pageMetadata({
    description: 'Read the notes people made public on Ink, and search them by title.',
    index: !query && notes.length > 0,
    path: page > 1 ? `/search?page=${page}` : '/search',
    title: `Search public notes${page > 1 ? `, page ${page}` : ''} | Ink`,
  })
}

/** The search page, `/search?q=<words>`: a card for each Public note whose title has every word. */
export default async function SearchPage(props: Props) {
  const { page, query } = await searchOf(props)
  const [{ logo }, { hasNextPage, notes, total }] = await Promise.all([
    getSiteSettings(),
    findPublicNotes(query, page),
  ])
  const href = (to: number) =>
    `/search?${new URLSearchParams({ ...(query && { q: query }), ...(to > 1 && { page: String(to) }) })}`

  const content = (
    <>
      <div className="flex flex-col gap-2.5">
        <h1 className="font-heading text-[clamp(38px,4.8vw,64px)] leading-none font-bold tracking-[-0.03em] text-balance wrap-anywhere">
          {query ? `Notes for “${query}”` : 'Public notes'}
        </h1>
        <p>
          {total > 0
            ? `${total} ${total === 1 ? 'note' : 'notes'}`
            : query
              ? 'No public note matches. Check the spelling or try fewer words.'
              : 'No one has made a note public yet.'}
        </p>
      </div>
      {notes.length > 0 && (
        <ul className="grid grid-cols-2 gap-x-3.5 gap-y-7 min-[621px]:grid-cols-[repeat(auto-fill,minmax(260px,1fr))] min-[621px]:gap-x-6 min-[621px]:gap-y-10">
          {notes.map((note) => (
            <li className="min-w-0" key={note.id}>
              <NoteCard note={note} />
            </li>
          ))}
        </ul>
      )}
      {total === 0 && query && (
        <Link
          className="flex min-h-12 items-center self-start rounded-[12px] bg-green-700 px-[22px] font-semibold text-white outline-none hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700"
          href="/search"
        >
          Show all public notes
        </Link>
      )}
      {(page > 1 || hasNextPage) && (
        <nav aria-label="Pages of notes" className="flex gap-7">
          {page > 1 && (
            <Link className={pageLink} href={href(page - 1)}>
              Previous notes
            </Link>
          )}
          {hasNextPage && (
            <Link className={pageLink} href={href(page + 1)}>
              More notes
            </Link>
          )}
        </nav>
      )}
    </>
  )

  return (
    <div className="flex min-h-full flex-col bg-background leading-[1.6] text-forest dark:text-foreground">
      <SiteHeader
        googleEnabled={Boolean(getGoogleConfig())}
        logo={logo}
        next={href(page)}
        query={query}
      />
      {/* No ads without notes: Google allows none on a page without content (support.google.com/adsense/answer/48182) */}
      {notes.length > 0 ? (
        <WithAds width={1240}>
          <div className={column}>{content}</div>
        </WithAds>
      ) : (
        <div className={cn(column, 'mx-auto w-full max-w-[1240px] flex-1 px-[max(20px,4vw)]')}>
          {content}
        </div>
      )}
      <SiteFooter>
        <Link className={footerLink} href="/login">
          Log in with a password
        </Link>
      </SiteFooter>
    </div>
  )
}
