'use client'
import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react'

import { SidebarIcon } from '@phosphor-icons/react'

import { Sidebar } from '@/components/Frontend/Sidebar'
import { SAVE_NOTE_EVENT } from '@/constants'

/** How long the sidebar stays after the mouse leaves it, so it can cross a gap without closing. */
const CLOSE_DELAY = 200

/** The sidebar's width: at first, at its narrowest and at its widest (px). */
const WIDTH = 260
const MIN_WIDTH = 200
const MAX_WIDTH = 420

/** How far an arrow key moves the sidebar's edge (px). */
const KEYBOARD_RESIZE_STEP = 10

const clampWidth = (width: number) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)))

/** The width it was resized to, kept from page to page: each page has its own header. */
let lastWidth = WIDTH

/** A mouse opens the sidebar by hovering, so its clicks on the button do nothing. */
const isMouse = (event: MouseEvent) =>
  (event.nativeEvent as globalThis.PointerEvent).pointerType === 'mouse'

/**
 * The header's sidebar button, and the sidebar floating over the page: a mouse opens it by hovering the button and
 * closes it by leaving it; a tap or the keyboard opens it with a backdrop, until a link, the backdrop or Escape closes
 * it. It never takes a place of its own next to the note. `brand` stands next to the button in the sidebar too, whose
 * top row covers the header's.
 */
export const SiteSidebar = ({ brand }: { brand: ReactNode }) => {
  const [open, setOpen] = useState<'hover' | 'tap' | null>(null)
  const [width, setWidth] = useState(lastWidth)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  // Set while the edge is dragged: the mouse may leave the sidebar then, without closing it
  const resize = useRef<{ startWidth: number; startX: number } | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const cancelClose = () => clearTimeout(closeTimer.current)
  useEffect(() => cancelClose, [])
  useEffect(() => {
    lastWidth = width
  }, [width])

  const show = (how: 'hover' | 'tap') => {
    cancelClose()
    setOpen((current) => current ?? how)
    // The open note's last change is saved now, so its new title and address are in the list
    if (!open) window.dispatchEvent(new Event(SAVE_NOTE_EVENT))
  }
  const close = () => {
    cancelClose()
    setOpen(null)
    if (open === 'tap') button.current?.focus()
  }

  const onKeyDown = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.key === 'Escape' && open) close()
  })
  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => onKeyDown(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  // The mouse was already on the button while the page was still loading: it doesn't enter it again
  const openIfHovered = useEffectEvent(() => {
    if (button.current?.matches(':hover') && window.matchMedia('(hover: hover)').matches)
      show('hover')
  })
  useEffect(() => openIfHovered(), [])

  // Mouse only: a touch "hover" is a tap, which the button's click already handles
  const onEnter = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') show('hover')
  }
  const onLeave = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || resize.current || open === 'tap') return
    cancelClose()
    closeTimer.current = setTimeout(() => setOpen(null), CLOSE_DELAY)
  }

  // Dragging the right edge. The pointer is captured, so the drag continues outside the window
  const onResizeStart = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.preventDefault() // no text selection while dragging
    event.currentTarget.setPointerCapture(event.pointerId)
    resize.current = { startWidth: width, startX: event.clientX }
    cancelClose()
  }
  const onResizeMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = resize.current
    if (start) setWidth(clampWidth(start.startWidth + event.clientX - start.startX))
  }
  const onResizeEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (!resize.current) return
    resize.current = null
    // Released outside the sidebar (its edge counts as inside): it closes, as if the mouse had just left it
    const under = document.elementFromPoint(event.clientX, event.clientY)
    if (!under || !panel.current?.contains(under)) onLeave(event)
  }
  const onResizeKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -KEYBOARD_RESIZE_STEP, ArrowRight: KEYBOARD_RESIZE_STEP }[event.key]
    if (!step) return
    event.preventDefault()
    setWidth((current) => clampWidth(current + step))
  }

  const buttonClass =
    '-ml-2.5 grid size-11 shrink-0 cursor-pointer place-items-center rounded-[10px] text-[#5f6b64] outline-none hover:text-forest focus-visible:outline-2 focus-visible:outline-green-700 dark:text-muted-foreground dark:hover:text-foreground'

  return (
    <>
      <button
        aria-expanded={open !== null}
        aria-label="Show sidebar"
        className={buttonClass}
        onClick={(event) => !isMouse(event) && show('tap')}
        onPointerEnter={onEnter}
        onPointerLeave={onLeave}
        ref={button}
        type="button"
      >
        <SidebarIcon className="size-5" />
      </button>
      {open === 'tap' && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-black/10 animate-in fade-in-0 supports-backdrop-filter:backdrop-blur-xs [animation-duration:150ms]"
          onClick={close}
        />
      )}
      {open && (
        <div
          className="fixed inset-y-0 left-0 z-50 flex max-w-[85vw] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground animate-in fade-in-0 slide-in-from-left-3 [animation-duration:150ms]"
          onClickCapture={(event) => {
            // After the click's own handlers have run: closing now would unmount the sidebar first
            if (open === 'tap' && (event.target as Element).closest('a, [data-closes-sidebar]')) {
              setTimeout(() => setOpen(null))
            }
          }}
          onPointerEnter={onEnter}
          onPointerLeave={onLeave}
          id="sidebar"
          ref={panel}
          style={{ width }}
        >
          {/* The header's own padding and height, so the button and the brand stay where they are */}
          <div className="flex h-[68px] shrink-0 items-center gap-1 px-6 max-[760px]:px-5">
            <button
              aria-label="Hide sidebar"
              autoFocus={open === 'tap'}
              className={buttonClass}
              onClick={(event) => !isMouse(event) && close()}
              type="button"
            >
              <SidebarIcon className="size-5" />
            </button>
            {brand}
          </div>
          <div className="min-h-0 flex-1">
            <Sidebar />
          </div>
          <div
            aria-controls="sidebar"
            aria-label="Resize sidebar"
            aria-orientation="vertical"
            aria-valuemax={MAX_WIDTH}
            aria-valuemin={MIN_WIDTH}
            aria-valuenow={width}
            className="sidebar__resizer"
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
    </>
  )
}
