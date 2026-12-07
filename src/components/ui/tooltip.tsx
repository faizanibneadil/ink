'use client'
import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip'
import type { ReactElement, ReactNode } from 'react'

import { cn } from '@/lib/utils'

/** Shares one open delay between the tooltips inside it: once one is shown, the next shows at once. */
const TooltipProvider = ({ delay = 400, ...props }: TooltipPrimitive.Provider.Props) => (
  <TooltipPrimitive.Provider delay={delay} {...props} />
)

/**
 * A small dark label next to its trigger, on hover / keyboard focus. `children` is the trigger element (a button);
 * `shortcut` is shown dimmed after the label, e.g. `⌘B`.
 */
const Tooltip = ({
  children,
  className,
  label,
  shortcut,
  side = 'bottom',
}: {
  children: ReactElement
  className?: string
  label: ReactNode
  shortcut?: string
  side?: TooltipPrimitive.Positioner.Props['side']
}) => (
  <TooltipPrimitive.Root>
    <TooltipPrimitive.Trigger render={children} />
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner className="z-[60]" side={side} sideOffset={6}>
        <TooltipPrimitive.Popup
          className={cn(
            'flex items-center gap-2 bg-foreground px-2 py-1 text-xs text-background shadow-md transition-[opacity,transform] duration-100 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0',
            className,
          )}
        >
          {label}
          {shortcut && <kbd className="font-sans text-background/60">{shortcut}</kbd>}
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  </TooltipPrimitive.Root>
)

export { Tooltip, TooltipProvider }
