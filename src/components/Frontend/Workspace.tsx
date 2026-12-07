'use client'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Group, Panel, Separator, usePanelRef } from 'react-resizable-panels'

import { SidebarLeftIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { Button } from '@/components/ui/button'
import { MOBILE_BREAKPOINT } from '@/constants'

/**
 * The website's two resizable panels: the sidebar (left) and the note (right).
 * The sidebar can be resized or dragged shut by its edge, and toggled with the button in the note's top bar.
 * On desktop it starts open; on mobile (narrower than MOBILE_BREAKPOINT) it starts closed, and it closes / opens
 * again when the screen crosses that width (e.g. a tablet is turned).
 */
export const Workspace = ({ children, sidebar, title }: { children: ReactNode; sidebar: ReactNode; title: string }) => {
  const sidebarRef = usePanelRef()
  const groupRef = useRef<HTMLDivElement>(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)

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

  const toggleSidebar = () => {
    if (sidebarRef.current?.isCollapsed()) sidebarRef.current.expand()
    else sidebarRef.current?.collapse()
  }

  return (
    <Group className="workspace" elementRef={groupRef} orientation="horizontal">
      <Panel
        className="bg-sidebar text-sidebar-foreground"
        collapsible
        defaultSize={260}
        groupResizeBehavior="preserve-pixel-size"
        id="sidebar"
        maxSize={420}
        minSize={200}
        onResize={(size) => setSidebarOpen(size.inPixels > 0)}
        panelRef={sidebarRef}
      >
        {sidebar}
      </Panel>
      <Separator className="workspace__separator" id="sidebar-separator" />
      <Panel className="flex h-full flex-col bg-background" id="note-panel" minSize={120}>
        <header className="flex h-11 shrink-0 items-center gap-2 px-2">
          <Button
            aria-controls="sidebar"
            aria-expanded={sidebarOpen}
            aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
            onClick={toggleSidebar}
            size="icon-sm"
            title={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
            variant="ghost"
          >
            <HugeiconsIcon icon={SidebarLeftIcon} />
          </Button>
          <span className="truncate text-sm">{title}</span>
        </header>
        <div className="flex-1 overflow-auto">{children}</div>
      </Panel>
    </Group>
  )
}
