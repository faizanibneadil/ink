import { randomBytes } from 'node:crypto'

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const LENGTH = 11

/** A note's id: 11 letters (capital and small) and numbers, like a YouTube video's. */
export const NOTE_ID_PATTERN = new RegExp(`^[0-9A-Za-z]{${LENGTH}}$`)

/** A new random note id. 62^11 (about 5 * 10^19) are possible: no two notes get the same one, and none can be guessed. */
export const newNoteId = (): string => {
  let id = ''
  while (id.length < LENGTH) {
    // Bytes from 248 (4 * 62) up are left out, or the first letters would come up more often
    for (const byte of randomBytes(LENGTH)) {
      if (byte < 248 && id.length < LENGTH) id += ALPHABET[byte % 62]
    }
  }
  return id
}
