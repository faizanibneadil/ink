'use client'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Group, Panel, type PanelSize, Separator, usePanelRef } from 'react-resizable-panels'

import { MOBILE_BREAKPOINT } from '@/constants'

const isOpen = (size: PanelSize) => size.inPixels > 0

/**
 * The website's three resizable columns: sidebar (left), page content (middle) and the note panel (right).
 * The side panels can be dragged to resize, dragged shut or toggled with the buttons in the top bar.
 * On desktop they start open; on mobile (narrower than MOBILE_BREAKPOINT) they start closed, and they close / open
 * again when the screen crosses that width (e.g. a tablet is turned).
 */
export const Workspace = ({ children }: { children: ReactNode }) => {
  const sidebarRef = usePanelRef()
  const notePanelRef = usePanelRef()
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [notePanelOpen, setNotePanelOpen] = useState(true)
  const groupRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const mobile = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const apply = () => {
      for (const panel of [sidebarRef.current, notePanelRef.current]) {
        if (mobile.matches) panel?.collapse()
        else panel?.expand()
      }
    }
    apply()
    // Until this is set, CSS keeps the side panels hidden on mobile, so the server-rendered page never shows them there
    groupRef.current?.setAttribute('data-ready', '')
    mobile.addEventListener('change', apply)
    return () => mobile.removeEventListener('change', apply)
  }, [sidebarRef, notePanelRef])

  const toggle = (panel: typeof sidebarRef) => {
    if (panel.current?.isCollapsed()) panel.current.expand()
    else panel.current?.collapse()
  }

  return (
    <Group className="workspace" elementRef={groupRef} orientation="horizontal">
      <Panel
        className="workspace__sidebar"
        collapsible
        defaultSize={260}
        groupResizeBehavior="preserve-pixel-size"
        id="sidebar"
        maxSize={480}
        minSize={200}
        onResize={(size) => setSidebarOpen(isOpen(size))}
        panelRef={sidebarRef}
      >
        <nav aria-label="Sidebar" className="workspace__panel-body">
          <p className="workspace__title">Ink</p>
        </nav>
      </Panel>
      <Separator className="workspace__separator" id="sidebar-separator" />
      <Panel className="workspace__main" id="main" minSize={120}>
        <header className="workspace__topbar">
          <button
            aria-controls="sidebar"
            aria-expanded={sidebarOpen}
            onClick={() => toggle(sidebarRef)}
            type="button"
          >
            {sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
          </button>
          <button
            aria-controls="note-panel"
            aria-expanded={notePanelOpen}
            onClick={() => toggle(notePanelRef)}
            type="button"
          >
            {notePanelOpen ? 'Close note' : 'Open note'}
          </button>
        </header>
        <div className="workspace__content">{children}</div>
      </Panel>
      <Separator className="workspace__separator" id="note-panel-separator" />
      <Panel
        className="workspace__note-panel"
        collapsible
        defaultSize={320}
        groupResizeBehavior="preserve-pixel-size"
        id="note-panel"
        maxSize={640}
        minSize={240}
        onResize={(size) => setNotePanelOpen(isOpen(size))}
        panelRef={notePanelRef}
      >
        <aside aria-label="Note" className="workspace__panel-body">
          <p>Note</p>
        </aside>
      </Panel>
    </Group>
  )
}
