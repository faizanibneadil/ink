'use client'
import { useEffect, useRef, useState } from 'react'

import { Radio } from '@base-ui/react/radio'
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group'

import {
  CheckIcon,
  CopyIcon,
  GlobeIcon,
  LinkIcon,
  LockIcon,
  type Icon,
  ExportIcon,
} from '@phosphor-icons/react'

import { Button } from '@ink/ui/components/button'
import { Input } from '@ink/ui/components/input'
import { Label } from '@ink/ui/components/label'
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@ink/ui/components/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ink/ui/components/tooltip'
import type { NoteSharedAccess, NoteVisibility } from '@/constants'
import { updateNote } from '@/utilities/notes-api'

type Sharing = { sharedAccess: NoteSharedAccess; visibility: NoteVisibility }

const VISIBILITIES: { icon: Icon; label: string; value: NoteVisibility }[] = [
  { icon: LockIcon, label: 'Private', value: 'private' },
  { icon: LinkIcon, label: 'Link', value: 'link' },
  { icon: GlobeIcon, label: 'Public', value: 'public' },
]

const SHARED_ACCESS: { label: string; value: NoteSharedAccess }[] = [
  { label: 'Read only', value: 'read' },
  { label: 'Read and write', value: 'write' },
]

/** What the choice means, in one sentence or two. */
const describe = ({ sharedAccess, visibility }: Sharing) => {
  if (visibility === 'private') return 'Only you can open this note.'
  const can = sharedAccess === 'write' ? 'read and change it' : 'read it'
  return visibility === 'link'
    ? `Anyone who has the link can ${can}. It does not appear in search.`
    : `Anyone can find this note in search, also on Google, and ${can}.`
}

/**
 * Joined buttons of which one is checked: a radio group (arrow keys move between them), filling the row.
 * `labelledBy` is the id of the element that names the group.
 */
const Segmented = <T extends string>({
  disabled,
  labelledBy,
  onChange,
  options,
  value,
}: {
  disabled?: boolean
  labelledBy: string
  onChange: (value: T) => void
  options: { icon?: Icon; label: string; value: T }[]
  value: T
}) => (
  <RadioGroupPrimitive
    aria-labelledby={labelledBy}
    className="flex w-full rounded-lg border border-input p-0.5 data-disabled:opacity-50"
    disabled={disabled}
    onValueChange={(next) => onChange(next as T)}
    value={value}
  >
    {options.map(({ icon: Icon, label, value: option }) => (
      <Radio.Root
        className="flex h-9 flex-auto items-center justify-center gap-1.5 rounded-md px-2 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none transition-colors not-data-disabled:hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:bg-muted data-checked:text-foreground data-disabled:cursor-not-allowed dark:data-checked:bg-input/50 [&_svg]:size-4 [&_svg]:shrink-0"
        key={option}
        nativeButton
        render={<button type="button" />}
        value={option}
      >
        {Icon && <Icon />}
        {label}
      </Radio.Root>
    ))}
  </RadioGroupPrimitive>
)

/** How long the copy button shows "Copied". */
const COPIED_FOR = 2000

/**
 * The header's Share button and its popup: who can see the note, what they can do, and its link with a copy button.
 *
 * `access`: `owner` and `guest` (the holder of a guest note, no login needed) may change these; a `reader` or
 * writer of someone else's note only gets the link.
 */
export const SharePopover = ({
  access,
  cover,
  flush,
  note,
}: {
  access: 'guest' | 'owner' | 'reader'
  /** The address of the note's cover, shown as people see it in search. */
  cover?: string | null
  /** Saves the note's text (useNoteAutosave), before the choice is saved. */
  flush: () => Promise<unknown>
  note: { id: string; sharedAccess?: NoteSharedAccess | null; visibility?: NoteVisibility | null }
}) => {
  const [stored, setStored] = useState<Sharing>({
    sharedAccess: note.sharedAccess ?? 'read',
    visibility: note.visibility ?? 'private',
  })
  // The note's own address: on the landing page the address bar says `/`
  const noteLink = () => `${window.location.origin}/${note.id}`
  // The choice being saved: shown at once, and put back if the save fails
  const [chosen, setChosen] = useState<Sharing | null>(null)
  const [failed, setFailed] = useState(false)
  const shown = chosen ?? stored
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(copiedTimer.current), [])

  const choose = async (next: Sharing) => {
    setFailed(false)
    setChosen(next)
    try {
      // One request at a time: the server writes the whole note back, so two at once could undo each other
      await flush()
      await updateNote(note.id, next)
      setStored(next)
    } catch {
      setFailed(true)
    }
    setChosen(null)
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(noteLink())
    } catch {
      return // Clipboard blocked (permissions, insecure page): nothing copied, so no "Copied"
    }
    setCopied(true)
    clearTimeout(copiedTimer.current)
    copiedTimer.current = setTimeout(() => setCopied(false), COPIED_FOR)
  }

  return (
    <Popover>
      {/* Icon only, named by its tooltip, to leave room in the header */}
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              render={
                <Button
                  aria-label="Share"
                  className="text-muted-foreground hover:text-foreground data-popup-open:text-foreground"
                  size="icon-sm"
                  variant="ghost"
                />
              }
            />
          }
        >
          <ExportIcon />
        </TooltipTrigger>
        <TooltipContent side="bottom">Share</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-[440px] max-w-[calc(100vw-24px)] gap-4 p-5">
        <PopoverHeader>
          <PopoverTitle>Share this note</PopoverTitle>
        </PopoverHeader>

        {access !== 'reader' && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium" id="share-access-label">
              Who can see
            </span>
            <Segmented
              disabled={chosen !== null}
              labelledBy="share-access-label"
              // Read only again: more people may be let in now than the ones who were allowed to write
              onChange={(visibility) => choose({ sharedAccess: 'read', visibility })}
              options={VISIBILITIES}
              value={shown.visibility}
            />
            {shown.visibility !== 'private' && (
              <>
                <span className="mt-2 text-sm font-medium" id="share-can-label">
                  What they can do
                </span>
                <Segmented
                  disabled={chosen !== null}
                  labelledBy="share-can-label"
                  onChange={(sharedAccess) => choose({ ...shown, sharedAccess })}
                  options={SHARED_ACCESS}
                  value={shown.sharedAccess}
                />
              </>
            )}
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {describe(shown)}
            </p>
            {failed && (
              <p className="text-sm text-destructive" role="alert">
                Couldn&apos;t change how this note is shared. Try again.
              </p>
            )}
          </div>
        )}

        {access === 'owner' && shown.visibility === 'public' && (
          <div className="flex items-center gap-3 rounded-xl bg-mint p-3 text-sm text-forest">
            {cover && (
              // eslint-disable-next-line @next/next/no-img-element -- an uploaded file, already made small
              <img
                alt=""
                className="aspect-video w-24 shrink-0 rounded-lg object-cover"
                src={cover}
              />
            )}
            People see this cover, the icon and the title in search.
          </div>
        )}

        {(access === 'reader' || shown.visibility !== 'private') && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="share-link">Link</Label>
            <div className="flex gap-2">
              <Input
                className="min-w-0 flex-1 text-sm"
                id="share-link"
                onFocus={(event) => event.target.select()}
                readOnly
                value={noteLink()}
              />
              <Button
                aria-live="polite"
                className="h-9"
                disabled={chosen !== null}
                onClick={copyLink}
                size="sm"
                variant="outline"
              >
                {copied ? <CheckIcon /> : <CopyIcon />}
                {copied ? 'Copied' : 'Copy link'}
              </Button>
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
