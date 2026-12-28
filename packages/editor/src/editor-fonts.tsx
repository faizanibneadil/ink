'use client'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/lora'
import '@fontsource-variable/merriweather'
import '@fontsource-variable/space-grotesk'

import { createStyleSpec } from '@blocknote/core'

export { NOTE_FONTS } from './fonts'

/**
 * BlockNote's Font style, as in BlockNote's docs (Custom Styles, "Font"): a string style rendered as a span with that
 * `font-family`. Set it with `editor.addStyles({ font })`, clear it with `editor.removeStyles({ font })`.
 * Not a React style as in the docs: React adds the text to the page too late for the browser's cursor, and what is typed
 * next would land at the start of the line.
 */
export const Font = createStyleSpec(
  { propSchema: 'string', type: 'font' },
  {
    render: (family) => {
      const dom = document.createElement('span')
      dom.style.fontFamily = family
      return { contentDOM: dom, dom }
    },
  },
)
