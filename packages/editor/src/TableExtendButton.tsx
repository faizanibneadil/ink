'use client'
import { useLayoutEffect, useRef } from 'react'

import { TableHandlesExtension } from '@blocknote/core/extensions'
import { ExtendButton, type ExtendButtonProps, useExtensionState } from '@blocknote/react'

/**
 * BlockNote's add-row and add-column bars, cut to the table's scroll box. A table wider than the note scrolls
 * sideways in its own box (styles.css), as Notion's do, but the bars float outside it, sized and placed by the
 * whole table: the add-row bar ran past the box and off the page, and the add-column button sat beyond the box's
 * right edge while that end of the table was scrolled out of sight. Here a bar shows only where the table shows.
 */
export const TableExtendButton = (props: ExtendButtonProps) => {
  const ref = useRef<HTMLSpanElement>(null)
  const blockId = useExtensionState(TableHandlesExtension, { selector: (state) => state?.block.id })

  useLayoutEffect(() => {
    // The floating box BlockNote positions (it sets its size and place in its style attribute)
    const floating = ref.current?.parentElement
    const wrapper = document.querySelector(`[data-id="${blockId}"] .tableWrapper`)
    if (!floating || !wrapper) return

    const clip = () => {
      const box = wrapper.getBoundingClientRect()
      const own = floating.getBoundingClientRect()
      // Cut sideways only: the add-row bar sits below the box and the add-column button beside it
      const left = Math.max(0, box.left - own.left)
      const right = Math.max(0, own.right - box.right)
      const clipPath = left || right ? `inset(0 ${right}px 0 ${left}px)` : ''
      const visibility = left + right >= own.width ? 'hidden' : ''
      // Only on a change: each write is itself a change to the style the observer below watches
      if (floating.style.clipPath !== clipPath) floating.style.clipPath = clipPath
      if (floating.style.visibility !== visibility) floating.style.visibility = visibility
    }
    clip()

    const observer = new MutationObserver(clip)
    observer.observe(floating, { attributeFilter: ['style'], attributes: true })
    return () => observer.disconnect()
  }, [blockId])

  return (
    <span ref={ref} style={{ display: 'contents' }}>
      <ExtendButton {...props} />
    </span>
  )
}
