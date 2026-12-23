/* eslint-disable @next/next/no-img-element -- uploaded files, already made small (utilities/shrink-image.ts) */
import Link from 'next/link'

import { NOTE_UNTITLED } from '@/constants'
import { normalizeCoverPosition } from '@/utilities/note-header'
import type { PublicNote } from '@/utilities/public-notes'
import { cn } from '@ink/ui/lib/utils'

const iconClass =
  'relative -mt-7 ml-2 size-[52px] rounded-[14px] border-3 border-background min-[621px]:ml-3.5'

/** A Public note on the search page: its cover, icon and title. Without an icon, the title's first letter. */
export const NoteCard = ({ note }: { note: PublicNote }) => {
  const title = note.title || NOTE_UNTITLED
  return (
    <Link
      className="group block rounded-[14px] outline-none focus-visible:outline-3 focus-visible:outline-offset-6 focus-visible:outline-green-700"
      href={`/${note.slug}`}
    >
      <span className="block aspect-video overflow-hidden rounded-[14px] bg-mist dark:bg-muted">
        {note.cover && (
          <img
            alt=""
            className="size-full object-cover transition-transform duration-200 group-hover:scale-104 motion-reduce:transition-none"
            loading="lazy"
            src={note.cover}
            style={{ objectPosition: `center ${normalizeCoverPosition(note.coverPosition)}%` }}
          />
        )}
      </span>
      {note.icon ? (
        <img
          alt=""
          className={cn(iconClass, 'bg-background object-cover')}
          loading="lazy"
          src={note.icon}
        />
      ) : (
        <span
          aria-hidden="true"
          className={cn(
            iconClass,
            'grid place-items-center bg-mint font-heading text-2xl leading-none font-bold text-forest',
          )}
        >
          {[...title][0]}
        </span>
      )}
      <span className="block px-1 pt-1.5 font-heading text-base leading-[1.2] font-bold tracking-[-0.01em] wrap-anywhere group-hover:underline min-[621px]:px-3.5 min-[621px]:pt-2 min-[621px]:text-2xl">
        {title}
      </span>
    </Link>
  )
}
