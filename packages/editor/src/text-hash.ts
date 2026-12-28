/** A short fingerprint of a note's text (FNV-1a, two passes), the same in the browser and on the server. Not for security. */
export const textHash = (content: unknown): string => {
  const text = JSON.stringify(content ?? null)
  let a = 0x811c9dc5
  let b = 0x9747b28c
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    a = Math.imul(a ^ code, 0x01000193)
    b = Math.imul(b ^ code, 0x5bd1e995)
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}
