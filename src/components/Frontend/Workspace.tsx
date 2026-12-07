'use client'
import { type PointerEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Group, Panel, Separator, usePanelRef } from 'react-resizable-panels'

import { RiSideBarLine } from '@remixicon/react'

import { SharePopover } from '@/components/Frontend/SharePopover'
import { ThemeToggle } from '@/components/Frontend/ThemeToggle'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { MOBILE_BREAKPOINT } from '@/constants'

/** How long the floating sidebar stays after the mouse leaves it, so it can cross a gap without closing. */
const PEEK_CLOSE_DELAY = 200

/** Width of the floating sidebar, and the docked sidebar's starting width. */
const SIDEBAR_WIDTH = 260

const ignoreClick = () => {}

/** Google's "G" in its own colours, as Google's sign-in button guidelines ask. */
const GoogleLogo = () => (
  <svg aria-hidden="true" className="size-4" viewBox="0 0 48 48">
    <path
      d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      fill="#FFC107"
    />
    <path d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" fill="#FF3D00" />
    <path d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" fill="#4CAF50" />
    <path d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" fill="#1976D2" />
  </svg>
)

/**
 * The website's two resizable panels: the sidebar (left) and the note (right), each with a top bar of the same height.
 *
 * - The sidebar can be resized or dragged shut by its edge, and toggled with the panel button (or ⌘B / Ctrl+B). The
 *   button sits at the same spot in both top bars: in the sidebar's while it is open, in the note's while it is closed.
 * - While it is closed, hovering that button with a mouse shows the sidebar floating over the note (the button stays
 *   under the mouse, now in the floating sidebar's top bar); it goes away when the mouse leaves it, or on Escape.
 *   A click on the button opens the sidebar for good.
 * - On desktop it starts open; on mobile (narrower than MOBILE_BREAKPOINT) it starts closed, and it closes / opens
 *   again when the screen crosses that width (e.g. a tablet is turned).
 */
export const Workspace = ({
  brand,
  children,
  sidebar,
  title,
}: {
  brand: ReactNode
  children: ReactNode
  sidebar: ReactNode
  title: string
}) => {
  const sidebarRef = usePanelRef()
  const groupRef = useRef<HTMLDivElement>(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [peeking, setPeeking] = useState(false)
  // The shortcut's label: ⌘B on Apple devices, Ctrl+B elsewhere (known after mount, so the server HTML matches)
  const [shortcut, setShortcut] = useState('⌘B')
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    const mobile = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const apply = () => {
      if (mobile.matches) sidebarRef.current?.collapse()
      else sidebarRef.current?.expand()
    }
    apply()
    // Until this is set, CSS keeps the sidebar hidden on mobile, so the server-rendered page never shows it there
    groupRef.current?.setAttribute('data-ready', '')
    mobile.addEventListener('change', apply)
    return () => mobile.removeEventListener('change', apply)
  }, [sidebarRef])

  const cancelClose = useCallback(() => clearTimeout(closeTimer.current), [])
  const closePeek = useCallback(() => {
    cancelClose()
    setPeeking(false)
  }, [cancelClose])

  const toggleSidebar = useCallback(() => {
    closePeek()
    if (sidebarRef.current?.isCollapsed()) sidebarRef.current.expand()
    else sidebarRef.current?.collapse()
  }, [closePeek, sidebarRef])

  // ⌘B / Ctrl+B toggles the sidebar; Escape closes the floating one
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && peeking) closePeek()
      if (event.key.toLowerCase() === 'b' && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
        event.preventDefault()
        toggleSidebar()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [peeking, closePeek, toggleSidebar])

  useEffect(() => cancelClose, [cancelClose])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the platform is only known in the browser
    if (!/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut('Ctrl+B')
  }, [])

  // Mouse only: a touch "hover" is a tap, which the button's click already handles
  const onPeekEnter = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || sidebarOpen) return
    cancelClose()
    setPeeking(true)
  }
  const onPeekLeave = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    cancelClose()
    closeTimer.current = setTimeout(() => setPeeking(false), PEEK_CLOSE_DELAY)
  }

  // `peek`: only the note's top bar has the hover handlers; inside the floating sidebar, the sidebar's own handlers
  // keep it open (the button's would start closing it when the mouse moves off the button)
  const renderToggle = (peek: boolean) => (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-controls="sidebar"
            aria-expanded={sidebarOpen}
            aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
            className="text-muted-foreground hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-sidebar-accent aria-expanded:hover:text-foreground"
            onClick={toggleSidebar}
            onPointerEnter={peek ? onPeekEnter : undefined}
            onPointerLeave={peek ? onPeekLeave : undefined}
            size="icon-sm"
            variant="ghost"
          />
        }
      >
        <RiSideBarLine />
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
        <Kbd>{shortcut}</Kbd>
      </TooltipContent>
    </Tooltip>
  )

  // The sidebar's top bar: the toggle at the same spot as in the note's top bar, then the brand
  const sidebarContent = (
    <div className="flex h-full min-w-[200px] flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 px-2">
        {renderToggle(false)}
        {brand}
      </div>
      <div className="min-h-0 flex-1">{sidebar}</div>
    </div>
  )

  return (
    <TooltipProvider delay={400}>
      <div className="relative h-full">
        <Group className="workspace" elementRef={groupRef} orientation="horizontal">
          <Panel
            className="bg-sidebar text-sidebar-foreground"
            collapsible
            defaultSize={SIDEBAR_WIDTH}
            groupResizeBehavior="preserve-pixel-size"
            id="sidebar"
            maxSize={420}
            minSize={200}
            onResize={(size) => {
              const open = size.inPixels > 0
              setSidebarOpen(open)
              if (open) closePeek()
            }}
            panelRef={sidebarRef}
          >
            {/* Only while open: a closed panel keeps its content in the page (and its links reachable by Tab) */}
            {sidebarOpen && sidebarContent}
          </Panel>
          <Separator className="workspace__separator" id="sidebar-separator" />
          <Panel className="flex h-full flex-col bg-background" id="note-panel" minSize={120}>
            <header className="flex h-11 shrink-0 items-center gap-1 border-b border-border px-2">
              {/* While the sidebar floats, its own toggle covers this spot */}
              {!sidebarOpen && !peeking && renderToggle(true)}
              <span className="truncate px-1 text-sm">{title}</span>
              {/* Placeholder: signing in is not built yet, so a click does nothing */}
              <Button className="ml-auto gap-2 text-sm font-normal" onClick={ignoreClick} size="sm" variant="outline">
                <GoogleLogo />
                Sign in with Google
              </Button>
              <ThemeToggle />
              <SharePopover />
            </header>
            <div className="flex-1 overflow-auto">{children}</div>
          </Panel>
        </Group>

        {/* The floating sidebar, while hovering the toggle of a closed sidebar. It covers the note's top bar from the
            same corner, so its own toggle lands under the mouse. Not rendered otherwise, so the sidebar's links are
            never in the page twice. */}
        {peeking && !sidebarOpen && (
          <div
            className="absolute inset-y-0 left-0 z-50 rounded-r-xl border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-2xl animate-in fade-in-0 slide-in-from-left-3 duration-150"
            onPointerEnter={onPeekEnter}
            onPointerLeave={onPeekLeave}
            style={{ width: SIDEBAR_WIDTH }}
          >
            {sidebarContent}
          </div>
        )}
      </div>
    </TooltipProvider>
  )
}
