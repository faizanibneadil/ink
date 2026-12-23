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
import type { NoteVisibility } from '@/constants'

const VISIBILITIES: { description: string; icon: Icon; label: string; value: NoteVisibility }[] = [
  { description: 'Only you can open this note.', icon: LockIcon, label: 'Private', value: 'private' },
  {
    description: 'Anyone who has the link can read it. It does not appear in search.',
    icon: LinkIcon,
    label: 'Link',
    value: 'link',
  },
  {
    description: 'Anyone can find this note in search and read it.',
    icon: GlobeIcon,
    label: 'Public',
    value: 'public',
  },
]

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

/** The note's address: the slug in the address bar follows the title (NotePage.tsx), so it is read when needed. */
const noteLink = () => window.location.origin + window.location.pathname

/**
 * The top bar's Share button and its popup: who can see the note, and its link with a copy button.
 *
 * `access`: `owner` may change who can see it; `guest` holds a guest note, which stays Private until the guest logs
 * in; a `reader` of someone else's note only gets the link.
 */
export const SharePopover = ({
  access,
  cover,
  onChange,
  visibility,
}: {
  access: 'guest' | 'owner' | 'reader'
  /** The address of the note's cover, shown as people see it in search. */
  cover?: string | null
  /** Saves the choice; rejects when it could not be saved. */
  onChange: (visibility: NoteVisibility) => Promise<void>
  visibility: NoteVisibility
}) => {
  // The choice being saved: shown at once, and put back if the save fails
  const [chosen, setChosen] = useState<NoteVisibility | null>(null)
  const [failed, setFailed] = useState(false)
  const shown = chosen ?? visibility
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(copiedTimer.current), [])

  const choose = async (next: NoteVisibility) => {
    setFailed(false)
    setChosen(next)
    try {
      await onChange(next)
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
      {/* Icon only, named by its tooltip, to leave room in the top bar */}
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
              disabled={access === 'guest' || chosen !== null}
              labelledBy="share-access-label"
              onChange={choose}
              options={VISIBILITIES}
              value={shown}
            />
            {/* Only the checked option's description, so the popup stays short */}
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {access === 'guest'
                ? 'Log in to share this note.'
                : VISIBILITIES.find(({ value }) => value === shown)?.description}
            </p>
            {failed && (
              <p className="text-sm text-destructive" role="alert">
                Couldn&apos;t change who can see this note. Try again.
              </p>
            )}
          </div>
        )}

        {access === 'owner' && shown === 'public' && (
          <div className="flex items-center gap-3 rounded-xl bg-mint p-3 text-sm text-forest">
            {cover && (
              // eslint-disable-next-line @next/next/no-img-element -- an uploaded file, already made small
              <img alt="" className="aspect-video w-24 shrink-0 rounded-lg object-cover" src={cover} />
            )}
            People see this cover, the icon and the title in search.
          </div>
        )}

        {(access === 'reader' || shown !== 'private') && (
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
