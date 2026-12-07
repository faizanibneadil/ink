'use client'
import { useEffect, useRef, useState } from 'react'

import {
  RiCheckLine,
  RiFileCopyLine,
  RiGlobalLine,
  RiLinkM,
  RiLockLine,
  type RemixiconComponentType,
  RiUpload2Line,
} from '@remixicon/react'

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

type Access = 'public' | 'private' | 'link'

/* Placeholder content: sharing is not built yet, so the choice is kept only while the page is open */
const ACCESS_OPTIONS: {
  description: string
  icon: RemixiconComponentType
  label: string
  value: Access
}[] = [
  {
    description: 'Anyone can find and view this note',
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
    description: 'Anyone who has the link can view',
    icon: RiLinkM,
    label: 'Anyone with the link',
    value: 'link',
  },
]

const DUMMY_LINK = 'https://ink.example.com/n/getting-started-7f3a2c'

/** How long the copy button shows "Copied". */
const COPIED_FOR = 2000

/** The top bar's Share button and its popup: who can see the note, and the note's link with a copy button. */
export const SharePopover = () => {
  const [access, setAccess] = useState<Access>('private')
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
      </PopoverContent>
    </Popover>
  )
}
