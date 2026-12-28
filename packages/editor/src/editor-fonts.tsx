'use client'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/lora'
import '@fontsource-variable/merriweather'
import '@fontsource-variable/space-grotesk'

import { createReactStyleSpec } from '@blocknote/react'

export { NOTE_FONTS } from './fonts'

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
