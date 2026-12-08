'use client'
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react'
import { Group, Panel, Separator, usePanelRef } from 'react-resizable-panels'

import { SidebarIcon } from '@phosphor-icons/react'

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

/** The sidebar's narrowest and widest, docked or floating (px). */
const SIDEBAR_MIN_WIDTH = 200
const SIDEBAR_MAX_WIDTH = 420

/** How far an arrow key moves the floating sidebar's edge (px). */
const KEYBOARD_RESIZE_STEP = 10

const clampWidth = (width: number) =>
  Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, Math.round(width)))

const ignoreClick = () => {}

/** Google's "G" in its own colours, as Google's sign-in button guidelines ask. */
const GoogleLogo = () => (
  <svg aria-hidden="true" className="size-4" viewBox="0 0 48 48">
    <path
      d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      fill="#FFC107"
    />
    <path
      d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      fill="#FF3D00"
    />
    <path
      d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      fill="#4CAF50"
    />
    <path
      d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      fill="#1976D2"
    />
  </svg>
)

/**
 * The website's two resizable panels: the sidebar (left) and the note (right), each with a top bar of the same height.
 *
 * - The sidebar can be resized or dragged shut by its edge, and toggled with the panel button (or ⌘B / Ctrl+B). The
 *   button sits at the same spot in both top bars: in the sidebar's while it is open, in the note's while it is closed.
 * - While it is closed, hovering that button with a mouse shows the sidebar floating over the note (the button stays
 *   under the mouse, now in the floating sidebar's top bar); it goes away when the mouse leaves it, or on Escape.
 *   A click on the button opens the sidebar for good. The floating sidebar can be resized by its right edge too; both
 *   share one width, so it opens docked at the width it had floating, and the other way round.
 * - It starts closed, on every screen (the server renders it closed too, so it never flashes open). If the screen
 *   becomes narrower than MOBILE_BREAKPOINT while it is open (e.g. a tablet is turned), it closes.
 * - On a phone (narrower than MOBILE_BREAKPOINT) it never takes the note's width: the button opens it floating over
 *   the note, with a backdrop. A tap on any of its links, on the backdrop, or Escape closes it.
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
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [peeking, setPeeking] = useState(false)
  // Phones: the sidebar floats over the note (mobileOpen) instead of docking next to it
  const [isMobile, setIsMobile] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  // The sidebar's width, shared by the docked panel and the floating one: resizing either one resizes both
  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_WIDTH)
  const peekRef = useRef<HTMLDivElement>(null)
  // Set while the floating sidebar's edge is dragged: the mouse may leave it then, without closing it
  const peekResize = useRef<{ startWidth: number; startX: number } | null>(null)
  // The shortcut's label: ⌘B on Apple devices, Ctrl+B elsewhere (known after mount, so the server HTML matches)
  const [shortcut, setShortcut] = useState('⌘B')
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    const mobile = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const apply = () => {
      setIsMobile(mobile.matches)
      if (mobile.matches) sidebarRef.current?.collapse()
      else setMobileOpen(false)
    }
    apply()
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
    if (isMobile) {
      setMobileOpen((open) => !open)
      return
    }
    if (sidebarRef.current?.isCollapsed()) {
      sidebarRef.current.expand()
      // Opens at the width it last had, docked or floating
      sidebarRef.current.resize(sidebarWidth)
    } else sidebarRef.current?.collapse()
  }, [closePeek, isMobile, sidebarRef, sidebarWidth])

  // ⌘B / Ctrl+B toggles the sidebar; Escape closes the floating one. An effect event reads the latest state, so the
  // listener is added once, not again on every change of the sidebar's width (each frame of a resize)
  const onKeyDown = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.key === 'Escape' && peeking) closePeek()
    if (event.key === 'Escape' && mobileOpen) setMobileOpen(false)
    if (
      event.key.toLowerCase() === 'b' &&
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey
    ) {
      event.preventDefault()
      toggleSidebar()
    }
  })
  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => onKeyDown(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  useEffect(() => cancelClose, [cancelClose])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the platform is only known in the browser
    if (!/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut('Ctrl+B')
  }, [])

  // Mouse only: a touch "hover" is a tap, which the button's click already handles
  const onPeekEnter = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || sidebarOpen || isMobile) return
    cancelClose()
    setPeeking(true)
  }
  const onPeekLeave = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || peekResize.current || mobileOpen) return
    cancelClose()
    closeTimer.current = setTimeout(() => setPeeking(false), PEEK_CLOSE_DELAY)
  }

  // Dragging the floating sidebar's right edge. The pointer is captured, so the drag continues outside the window
  const onResizeStart = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault() // no text selection while dragging
    event.currentTarget.setPointerCapture(event.pointerId)
    peekResize.current = { startWidth: sidebarWidth, startX: event.clientX }
    cancelClose()
  }
  const onResizeMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = peekResize.current
    if (start) setSidebarWidth(clampWidth(start.startWidth + event.clientX - start.startX))
  }
  const onResizeEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (!peekResize.current) return
    peekResize.current = null
    // Released outside the floating sidebar (its edge counts as inside): it closes, as if the mouse had just left it
    const under = document.elementFromPoint(event.clientX, event.clientY)
    const inside = !!under && !!peekRef.current?.contains(under)
    if (!inside && event.pointerType === 'mouse') onPeekLeave(event)
  }
  const onResizeKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -KEYBOARD_RESIZE_STEP, ArrowRight: KEYBOARD_RESIZE_STEP }[event.key]
    if (!step) return
    event.preventDefault()
    setSidebarWidth((width) => clampWidth(width + step))
  }

  // `peek`: only the note's top bar has the hover handlers; inside the floating sidebar, the sidebar's own handlers
  // keep it open (the button's would start closing it when the mouse moves off the button)
  const open = sidebarOpen || mobileOpen
  const renderToggle = (peek: boolean) => (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-controls={isMobile ? 'sidebar-peek' : 'sidebar'}
            aria-expanded={open}
            aria-label={open ? 'Hide sidebar' : 'Show sidebar'}
            className="text-muted-foreground hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-sidebar-accent aria-expanded:hover:text-foreground"
            onClick={toggleSidebar}
            onPointerEnter={peek ? onPeekEnter : undefined}
            onPointerLeave={peek ? onPeekLeave : undefined}
            size="icon-sm"
            variant="ghost"
          />
        }
      >
        <SidebarIcon />
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {open ? 'Hide sidebar' : 'Show sidebar'}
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
        <Group className="workspace" orientation="horizontal">
          <Panel
            className="bg-sidebar text-sidebar-foreground"
            collapsible
            // Closed at first; it opens at sidebarWidth (toggleSidebar)
            defaultSize={0}
            groupResizeBehavior="preserve-pixel-size"
            id="sidebar"
            maxSize={SIDEBAR_MAX_WIDTH}
            minSize={SIDEBAR_MIN_WIDTH}
            onResize={(size) => {
              const open = size.inPixels > 0
              setSidebarOpen(open)
              if (open) setSidebarWidth(clampWidth(size.inPixels))
              if (open) closePeek()
            }}
            panelRef={sidebarRef}
          >
            {/* Only while open: a closed panel keeps its content in the page (and its links reachable by Tab) */}
            {sidebarOpen && sidebarContent}
          </Panel>
          {/* Phones: no dragging the docked sidebar open, it would take the note's width */}
          <Separator className="workspace__separator" disabled={isMobile} id="sidebar-separator" />
          <Panel className="flex h-full flex-col bg-background" id="note-panel" minSize={120}>
            <header className="flex h-11 shrink-0 items-center gap-1 border-b border-border px-2">
              {/* While the sidebar floats, its own toggle covers this spot */}
              {!sidebarOpen && !peeking && !mobileOpen && renderToggle(true)}
              <span className="truncate px-1 text-sm">{title}</span>
              <div className="ml-auto flex items-center gap-1">
                <ThemeToggle />
                <SharePopover />
                {/* Placeholder: signing in is not built yet, so a click does nothing */}
                <Button
                  className="gap-2 text-sm font-normal"
                  onClick={ignoreClick}
                  size="sm"
                  variant="outline"
                >
                  <GoogleLogo />
                  Sign In
                </Button>
              </div>
            </header>
            <div className="flex-1 overflow-auto">{children}</div>
          </Panel>
        </Group>

        {/* The floating sidebar, while hovering the toggle of a closed sidebar. It covers the note's top bar from the
            same corner, so its own toggle lands under the mouse. Not rendered otherwise, so the sidebar's links are
            never in the page twice. */}
        {/* Phones: a tap outside the floating sidebar closes it */}
        {mobileOpen && (
          <div
            aria-hidden="true"
            className="absolute inset-0 z-40 bg-black/10 animate-in fade-in-0 supports-backdrop-filter:backdrop-blur-xs [animation-duration:150ms]"
            onClick={() => setMobileOpen(false)}
          />
        )}
        {(peeking || mobileOpen) && !sidebarOpen && (
          <div
            className="absolute inset-y-0 left-0 z-50 max-w-[85vw] rounded-r-xl border-r border-sidebar-border bg-sidebar text-sidebar-foreground animate-in fade-in-0 slide-in-from-left-3 [animation-duration:150ms]"
            // Phones: following any of its links closes it, so the note shows without another tap on the button
            onClickCapture={(event) => {
              if (mobileOpen && (event.target as Element).closest('a')) setMobileOpen(false)
            }}
            onPointerEnter={onPeekEnter}
            onPointerLeave={onPeekLeave}
            id="sidebar-peek"
            ref={peekRef}
            style={{ width: sidebarWidth }}
          >
            {sidebarContent}
            {/* Its right edge: drag (or focus it and use the arrow keys) to resize, like the docked sidebar's edge */}
            <div
              aria-controls="sidebar-peek"
              aria-label="Resize sidebar"
              aria-orientation="vertical"
              aria-valuemax={SIDEBAR_MAX_WIDTH}
              aria-valuemin={SIDEBAR_MIN_WIDTH}
              aria-valuenow={sidebarWidth}
              className="peek__resizer"
              onKeyDown={onResizeKey}
              onLostPointerCapture={onResizeEnd}
              onPointerDown={onResizeStart}
              onPointerMove={onResizeMove}
              onPointerUp={onResizeEnd}
              role="separator"
              tabIndex={0}
            />
          </div>
        )}
      </div>
    </TooltipProvider>
  )
}
