'use client'
import { MoonIcon, SunIcon } from '@phosphor-icons/react'

import { THEME_STORAGE_KEY } from '@/constants'

/**
 * Switches between the light and the dark theme, and remembers the choice (THEME_STORAGE_KEY). Until the visitor
 * picks one, the page follows the device's setting (the script in src/app/(frontend)/layout.tsx).
 * The icon and label come from the `dark` class through CSS, so the server-rendered button needs no theme.
 */
export const ThemeToggle = ({ className }: { className: string }) => {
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
    <button className={className} onClick={toggle} type="button">
      <MoonIcon className="dark:hidden" />
      <SunIcon className="hidden dark:block" />
      <span className="sr-only dark:hidden">Dark theme</span>
      <span className="sr-only not-dark:hidden">Light theme</span>
    </button>
  )
}
