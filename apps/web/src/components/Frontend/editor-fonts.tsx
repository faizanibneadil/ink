'use client'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/lora'
import '@fontsource-variable/merriweather'
import '@fontsource-variable/space-grotesk'

import { createReactStyleSpec } from '@blocknote/react'

/**
 * The fonts a note's text can take: the value stored in BlockNote's `font` style is the CSS `font-family`. The font
 * files come from Fontsource (bundled with the site), so they work offline and with no third-party requests.
 */
export const NOTE_FONTS = [
  { family: "'Inter Variable', sans-serif", label: 'Inter' },
  { family: "'Lora Variable', serif", label: 'Lora' },
  { family: "'Merriweather Variable', serif", label: 'Merriweather' },
  { family: "'Space Grotesk Variable', sans-serif", label: 'Space Grotesk' },
  { family: "'JetBrains Mono Variable', monospace", label: 'JetBrains Mono' },
] as const

/**
 * BlockNote's Font style, as in BlockNote's docs (Custom Styles, "Font"): a string style rendered as a span with that
 * `font-family`. Set it with `editor.addStyles({ font })`, clear it with `editor.removeStyles({ font })`.
 */
export const Font = createReactStyleSpec(
  { propSchema: 'string', type: 'font' },
  {
    render: (props) => <span ref={props.contentRef} style={{ fontFamily: props.value }} />,
  },
)
