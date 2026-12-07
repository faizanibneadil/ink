'use client'
import { useEffect, useRef, useState } from 'react'

import { Radio } from '@base-ui/react/radio'
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group'

import {
  RiCheckLine,
  RiFileCopyLine,
  RiFilePdf2Line,
  RiGlobalLine,
  RiLinkM,
  RiLockLine,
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
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Separator } from '@/components/ui/separator'

type Access = 'public' | 'private' | 'link'

type Permission = 'read' | 'write'

/** What the people the note is shared with may do with it. */
const PERMISSIONS: { label: string; value: Permission }[] = [
  { label: 'Read', value: 'read' },
  { label: 'Write', value: 'write' },
]

/* Placeholder content: sharing is not built yet, so the choice is kept only while the page is open */
const ACCESS_OPTIONS: {
  description: string
  icon: RemixiconComponentType
  label: string
  value: Access
}[] = [
  {
    description: 'Anyone can find and open this note',
    icon: RiGlobalLine,
    label: 'Public',
    value: 'public',
  },
  {
    description: 'Only you can open this note',
    icon: RiLockLine,
    label: 'Private',
    value: 'private',
  },
  {
    description: 'Anyone who has the link can open it',
    icon: RiLinkM,
    label: 'Anyone with the link',
    value: 'link',
  },
]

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
      <PopoverContent align="end" className="w-80 gap-4 p-4">
        <PopoverHeader>
          <PopoverTitle>Share this note</PopoverTitle>
          <PopoverDescription>Choose who can see it.</PopoverDescription>
        </PopoverHeader>

        <RadioGroup
          aria-label="Who can see this note"
          className="gap-1"
          onValueChange={(value) => setAccess(value as Access)}
          value={access}
        >
          {ACCESS_OPTIONS.map(({ description, icon: Icon, label, value }) => (
            <Label
              className="cursor-pointer items-start gap-3 rounded-md p-2 font-normal hover:bg-muted has-data-checked:bg-muted"
              key={value}
            >
              <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="flex flex-1 flex-col gap-1">
                <span className="font-medium">{label}</span>
                <span className="text-xs leading-snug text-muted-foreground">{description}</span>
              </span>
              <RadioGroupItem className="mt-0.5" value={value} />
            </Label>
          ))}
        </RadioGroup>

        {/* A private note is shared with no one, so there is no access to give */}
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium" id="share-permission-label">
            Access
          </span>
          {/* Two joined buttons, one checked: a radio group (arrow keys move between them) */}
          <RadioGroupPrimitive
            aria-labelledby="share-permission-label"
            className="inline-flex rounded-lg border border-input p-0.5 data-disabled:opacity-50"
            disabled={access === 'private'}
            onValueChange={(value) => setPermission(value as Permission)}
            value={permission}
          >
            {PERMISSIONS.map(({ label, value }) => (
              <Radio.Root
                className="h-7 rounded-md px-2.5 text-xs font-medium text-muted-foreground outline-none transition-colors not-data-disabled:hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:bg-muted data-checked:text-foreground data-disabled:cursor-not-allowed dark:data-checked:bg-input/50"
                key={value}
                nativeButton
                render={<button type="button" />}
                value={value}
              >
                {label}
              </Radio.Root>
            ))}
          </RadioGroupPrimitive>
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
