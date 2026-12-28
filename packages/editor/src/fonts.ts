/**
 * The fonts a note's text can take: the value stored in BlockNote's `font` style is the CSS `font-family`. The font
 * files come from Fontsource (imported by editor-fonts.tsx, bundled with the site), so they work offline and with no
 * third-party requests.
 */
export const NOTE_FONTS = [
  { family: "'Inter Variable', sans-serif", label: 'Inter' },
  { family: "'Lora Variable', serif", label: 'Lora' },
  { family: "'Merriweather Variable', serif", label: 'Merriweather' },
  { family: "'Space Grotesk Variable', sans-serif", label: 'Space Grotesk' },
  { family: "'JetBrains Mono Variable', monospace", label: 'JetBrains Mono' },
] as const
