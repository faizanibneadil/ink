'use client'
import { useRef, useState } from 'react'

import {
  ArrowSquareOutIcon,
  CheckIcon,
  ClockCounterClockwiseIcon,
  CopyIcon,
  FloppyDiskIcon,
  type Icon,
  WarningIcon,
} from '@phosphor-icons/react'

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@ink/ui/components/alert-dialog'
import { Button, buttonVariants } from '@ink/ui/components/button'

const Choice = ({
  icon: Icon,
  label,
  onClick,
  result,
}: {
  icon: Icon
  label: string
  onClick: () => void
  /** What happens to the two texts. */
  result: string
}) => (
  <button
    className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-border p-3 text-left transition-colors outline-none hover:border-green-700 hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:hover:border-green-500"
    onClick={onClick}
    type="button"
  >
    <Icon className="size-5 shrink-0 text-green-700 dark:text-green-500" />
    <span className="flex flex-col">
      <span className="text-[15px] font-medium">{label}</span>
      <span className="text-muted-foreground">{result}</span>
    </span>
  </button>
)

/**
 * Asks which text to keep when the note was saved somewhere else while it was edited here (useNoteAutosave's
 * `conflict`). It stays until one is picked, so no text is lost unasked, and no button has the focus at first: it opens
 * while the person types, and a space would press it.
 */
export const NoteChangedDialog = ({
  getText,
  noteId,
  onLoadLatest,
  onSaveMine,
  open,
}: {
  /** The text written here, to copy. */
  getText: () => string
  noteId: string | null
  onLoadLatest: () => void
  onSaveMine: () => void
  open: boolean
}) => {
  const popup = useRef<HTMLDivElement>(null)
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(getText())
      setCopied(true)
    } catch {
      // Clipboard blocked: nothing copied, so no "Copied"
    }
  }

  return (
    // No onOpenChange: Escape leaves it open
    <AlertDialog onOpenChangeComplete={() => setCopied(false)} open={open}>
      <AlertDialogContent className="gap-5" initialFocus={popup} ref={popup} tabIndex={-1}>
        <div className="flex flex-col gap-2">
          <span className="mb-1 grid size-10 place-items-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
            <WarningIcon className="size-5" weight="fill" />
          </span>
          <AlertDialogTitle className="font-heading text-xl font-semibold">
            This note has changed
          </AlertDialogTitle>
          <AlertDialogDescription className="text-[15px] leading-normal">
            It was saved somewhere else while you had it open, so your latest changes are not saved
            yet. Which version do you want to keep?
          </AlertDialogDescription>
        </div>
        <div className="flex flex-col gap-2">
          <Choice
            icon={FloppyDiskIcon}
            label="Save my version"
            onClick={onSaveMine}
            result="Your text replaces the other changes."
          />
          <Choice
            icon={ClockCounterClockwiseIcon}
            label="Load the latest version"
            onClick={onLoadLatest}
            result="Your unsaved changes are removed."
          />
        </div>
        <div className="-mx-2 -mb-2 flex flex-wrap gap-x-1">
          <Button aria-live="polite" className="h-11 sm:h-9" onClick={copy} variant="ghost">
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied ? 'Copied' : 'Copy my text'}
          </Button>
          <a
            className={buttonVariants({ className: 'h-11 sm:h-9', variant: 'ghost' })}
            href={`/${noteId}?latest`}
            rel="noreferrer"
            target="_blank"
          >
            <ArrowSquareOutIcon />
            See the latest version
          </a>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
