import Link from 'next/link'

import { NOTE_UNTITLED } from '@/constants'
import type { PublicNote } from '@/utilities/public-notes'

/** A Public note on the search page: its title, with the title's first letter as its picture. */
export const NoteCard = ({ note }: { note: PublicNote }) => {
  const title = note.title || NOTE_UNTITLED
  return (
    <Link
      className="group block rounded-[14px] outline-none focus-visible:outline-3 focus-visible:outline-offset-6 focus-visible:outline-green-700"
      href={`/${note.id}`}
    >
      <span
        aria-hidden="true"
        className="grid aspect-video place-items-center rounded-[14px] bg-mint font-heading text-5xl leading-none font-bold text-forest"
      >
        {[...title][0]}
      </span>
      <span className="block px-1 pt-1.5 font-heading text-base leading-[1.2] font-bold tracking-[-0.01em] wrap-anywhere group-hover:underline min-[621px]:px-3.5 min-[621px]:pt-2 min-[621px]:text-2xl">
        {title}
      </span>
    </Link>
  )
}
