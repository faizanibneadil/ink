'use client'
import { type PointerEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Group, Panel, Separator, usePanelRef } from 'react-resizable-panels'

import { PanelLeftCloseIcon, PanelLeftOpenIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { Button } from '@/components/ui/button'
import { MOBILE_BREAKPOINT } from '@/constants'

/** How long the floating sidebar stays after the mouse leaves it, so it can cross the gap from the button. */
const PEEK_CLOSE_DELAY = 150

/**
 * The website's two resizable panels: the sidebar (left) and the note (right).
 * The sidebar can be resized or dragged shut by its edge, and toggled with the button in the note's top bar.
 * While it is closed, hovering that button with a mouse shows the sidebar floating over the note; it goes away when
 * the mouse leaves both (or on Escape). A click on the button still opens the sidebar for good.
 * On desktop it starts open; on mobile (narrower than MOBILE_BREAKPOINT) it starts closed, and it closes / opens
 * again when the screen crosses that width (e.g. a tablet is turned).
 */
export const Workspace = ({ children, sidebar, title }: { children: ReactNode; sidebar: ReactNode; title: string }) => {
  const sidebarRef = usePanelRef()
  const groupRef = useRef<HTMLDivElement>(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [peeking, setPeeking] = useState(false)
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

  useEffect(() => {
    if (!peeking) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePeek()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [peeking, closePeek])

  useEffect(() => cancelClose, [cancelClose])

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

  const toggleSidebar = () => {
    closePeek()
    if (sidebarRef.current?.isCollapsed()) sidebarRef.current.expand()
    else sidebarRef.current?.collapse()
  }

  const label = sidebarOpen ? 'Close sidebar' : 'Open sidebar'

  return (
    <div className="relative h-full">
      <Group className="workspace" elementRef={groupRef} orientation="horizontal">
        <Panel
          className="bg-sidebar text-sidebar-foreground"
          collapsible
          defaultSize={260}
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
          {sidebarOpen && sidebar}
        </Panel>
        <Separator className="workspace__separator" id="sidebar-separator" />
        <Panel className="flex h-full flex-col bg-background" id="note-panel" minSize={120}>
          <header className="flex h-11 shrink-0 items-center gap-2 px-2">
            <Button
              aria-controls="sidebar"
              aria-expanded={sidebarOpen}
              aria-label={label}
              className="text-muted-foreground hover:text-foreground aria-expanded:bg-transparent aria-expanded:text-muted-foreground aria-expanded:hover:bg-muted aria-expanded:hover:text-foreground"
              onClick={toggleSidebar}
              onPointerEnter={onPeekEnter}
              onPointerLeave={onPeekLeave}
              size="icon-sm"
              title={label}
              variant="ghost"
            >
              {/* Hugeicons names these by the panel's state: "open" draws the arrow that closes it, and the reverse */}
              <HugeiconsIcon icon={sidebarOpen ? PanelLeftOpenIcon : PanelLeftCloseIcon} strokeWidth={1.75} />
            </Button>
            <span className="truncate text-sm">{title}</span>
          </header>
          <div className="flex-1 overflow-auto">{children}</div>
        </Panel>
      </Group>

      {/* The floating sidebar shown while hovering the button of a closed sidebar. Below the top bar, so the button
          stays visible and clickable. Not rendered otherwise, so the sidebar's links are never in the page twice. */}
      {peeking && !sidebarOpen && (
        <div
          className="absolute top-11 bottom-3 left-0 z-50 w-[260px] border border-l-0 border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xl animate-in fade-in-0 slide-in-from-left-4 duration-150"
          onPointerEnter={onPeekEnter}
          onPointerLeave={onPeekLeave}
        >
          {sidebar}
        </div>
      )}
    </div>
  )
}
