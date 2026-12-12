'use client'
import { useEffect, useRef, useState } from 'react'

import { Radio } from '@base-ui/react/radio'
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group'

import {
  CheckIcon,
  EyeIcon,
  CopyIcon,
  FilePdfIcon,
  GlobeIcon,
  LinkIcon,
  LockIcon,
  PencilSimpleIcon,
  type Icon,
  ExportIcon,
} from '@phosphor-icons/react'

import { Badge } from '@ink/ui/components/badge'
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
import { Separator } from '@ink/ui/components/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ink/ui/components/tooltip'

type Access = 'public' | 'private' | 'link'

type Permission = 'read' | 'write'

/** What the people the note is shared with may do with it. */
const PERMISSIONS: { icon: Icon; label: string; value: Permission }[] = [
  { icon: EyeIcon, label: 'Read', value: 'read' },
  { icon: PencilSimpleIcon, label: 'Write', value: 'write' },
]

/* Placeholder content: sharing is not built yet, so the choice is kept only while the page is open */
const ACCESS_OPTIONS: {
  description: string
  icon: Icon
  label: string
  value: Access
}[] = [
  {
    description: 'Anyone can find and open this note.',
    icon: GlobeIcon,
    label: 'Public',
    value: 'public',
  },
  {
    description: 'Only you can open this note.',
    icon: LockIcon,
    label: 'Private',
    value: 'private',
  },
  {
    description: 'Anyone who has the link can open it.',
    icon: LinkIcon,
    label: 'Anyone',
    value: 'link',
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
        className="flex h-7 flex-auto items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium whitespace-nowrap text-muted-foreground outline-none transition-colors not-data-disabled:hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:bg-muted data-checked:text-foreground data-disabled:cursor-not-allowed dark:data-checked:bg-input/50 [&_svg]:size-3.5 [&_svg]:shrink-0"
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

const DUMMY_LINK = 'https://ink.example.com/getting-started'

/** How long the copy button shows "Copied". */
const COPIED_FOR = 2000

/**
 * The top bar's Share button and its popup: who can see the note, what they may do with it (read / write), the note's
 * link with a copy button, and Download as PDF (coming soon).
 *
 * `locked`: a guest note, which only this browser can open until it is claimed. It shows as Private, and nothing can
 * be changed until the guest logs in.
 */
export const SharePopover = ({ locked = false }: { locked?: boolean }) => {
  const [chosenAccess, setAccess] = useState<Access>('private')
  const access = locked ? 'private' : chosenAccess
  const [permission, setPermission] = useState<Permission>('read')
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(copiedTimer.current), [])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(DUMMY_LINK)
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
      <PopoverContent align="end" className="w-96 gap-4 p-4">
        <PopoverHeader>
          <PopoverTitle>Share this note</PopoverTitle>
        </PopoverHeader>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium" id="share-access-label">
            Who can see
          </span>
          <Segmented
            disabled={locked}
            labelledBy="share-access-label"
            onChange={setAccess}
            options={ACCESS_OPTIONS}
            value={access}
          />
          {/* Only the checked option's description, so the popup stays short */}
          <p aria-live="polite" className="text-xs text-muted-foreground">
            {locked
              ? 'Log in to share this note.'
              : ACCESS_OPTIONS.find((option) => option.value === access)?.description}
          </p>
        </div>

        {/* A private note is shared with no one, so there is no access to give */}
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium" id="share-permission-label">
            Access
          </span>
          <Segmented
            disabled={access === 'private'}
            labelledBy="share-permission-label"
            onChange={setPermission}
            options={PERMISSIONS}
            value={permission}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="share-link">Link</Label>
          <div className="flex gap-2">
            <Input
              className="min-w-0 flex-1 text-xs"
              id="share-link"
              onFocus={(event) => event.target.select()}
              readOnly
              value={DUMMY_LINK}
            />
            <Button
              aria-live="polite"
              onClick={copyLink}
              size="sm"
              className="h-8"
              variant="outline"
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
        </div>

        <Separator />

        {/* Not built yet: disabled, with a "Coming soon" badge */}
        <Button className="w-full justify-start" disabled variant="outline">
          <FilePdfIcon />
          Download as PDF
          <Badge className="ml-auto" variant="secondary">
            Coming soon
          </Badge>
        </Button>
      </PopoverContent>
    </Popover>
  )
}
