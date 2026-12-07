'use client'
import { useEffect, useRef, useState } from 'react'

import { Radio } from '@base-ui/react/radio'
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group'

import {
  RiCheckLine,
  RiEyeLine,
  RiFileCopyLine,
  RiFilePdf2Line,
  RiGlobalLine,
  RiLinkM,
  RiLockLine,
  RiPencilLine,
  type RemixiconComponentType,
  RiUpload2Line,
} from '@remixicon/react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'

type Access = 'public' | 'private' | 'link'

type Permission = 'read' | 'write'

/** What the people the note is shared with may do with it. */
const PERMISSIONS: { icon: RemixiconComponentType; label: string; value: Permission }[] = [
  { icon: RiEyeLine, label: 'Read', value: 'read' },
  { icon: RiPencilLine, label: 'Write', value: 'write' },
]

/* Placeholder content: sharing is not built yet, so the choice is kept only while the page is open */
const ACCESS_OPTIONS: {
  description: string
  icon: RemixiconComponentType
  label: string
  value: Access
}[] = [
  {
    description: 'Anyone can find and open this note.',
    icon: RiGlobalLine,
    label: 'Public',
    value: 'public',
  },
  {
    description: 'Only you can open this note.',
    icon: RiLockLine,
    label: 'Private',
    value: 'private',
  },
  {
    description: 'Anyone who has the link can open it.',
    icon: RiLinkM,
    label: 'Anyone with link',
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
  options: { icon?: RemixiconComponentType; label: string; value: T }[]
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

const DUMMY_LINK = 'https://ink.example.com/n/getting-started-7f3a2c'

/** How long the copy button shows "Copied". */
const COPIED_FOR = 2000

/**
 * The top bar's Share button and its popup: who can see the note, what they may do with it (read / write), the note's
 * link with a copy button, and Download as PDF (coming soon).
 */
export const SharePopover = () => {
  const [access, setAccess] = useState<Access>('private')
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
      <PopoverTrigger render={<Button className="text-sm font-normal" size="sm" variant="ghost" />}>
        <RiUpload2Line />
        Share
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 gap-4 p-4">
        <PopoverHeader>
          <PopoverTitle>Share this note</PopoverTitle>
        </PopoverHeader>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium" id="share-access-label">
            Who can see
          </span>
          <Segmented
            labelledBy="share-access-label"
            onChange={setAccess}
            options={ACCESS_OPTIONS}
            value={access}
          />
          {/* Only the checked option's description, so the popup stays short */}
          <p aria-live="polite" className="text-xs text-muted-foreground">
            {ACCESS_OPTIONS.find((option) => option.value === access)?.description}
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
              {copied ? <RiCheckLine /> : <RiFileCopyLine />}
              {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
        </div>

        <Separator />

        {/* Not built yet: disabled, with a "Coming soon" badge */}
        <Button className="w-full justify-start" disabled variant="outline">
          <RiFilePdf2Line />
          Download as PDF
          <Badge className="ml-auto" variant="secondary">
            Coming soon
          </Badge>
        </Button>
      </PopoverContent>
    </Popover>
  )
}
