'use client'
import { MoonIcon, SunIcon } from '@phosphor-icons/react'

import { Button } from '@ink/ui/components/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ink/ui/components/tooltip'
import { THEME_STORAGE_KEY } from '@/constants'

/**
 * Switches between the light and the dark theme, and remembers the choice (THEME_STORAGE_KEY). Until the visitor
 * picks one, the page follows the device's setting (the script in src/app/(frontend)/layout.tsx).
 * The icon and label come from the `dark` class through CSS, so the server-rendered button needs no theme.
 */
export const ThemeToggle = () => {
  const toggle = () => {
    const dark = !document.documentElement.classList.contains('dark')
    document.documentElement.classList.toggle('dark', dark)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light')
    } catch {
      // Storage blocked (private mode, settings): the theme still changes for this page
    }
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label="Toggle light / dark theme"
            className="text-muted-foreground hover:text-foreground"
            onClick={toggle}
            size="icon-sm"
            variant="ghost"
          />
        }
      >
        <MoonIcon className="dark:hidden" />
        <SunIcon className="hidden dark:block" />
      </TooltipTrigger>
      <TooltipContent side="bottom">
        <span className="dark:hidden">Dark theme</span>
        <span className="hidden dark:inline">Light theme</span>
      </TooltipContent>
    </Tooltip>
  )
}
