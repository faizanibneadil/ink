import { addDataAndFileToRequest, type Endpoint } from 'payload'

import { NOTE_CLAIM_MAX } from '@/constants'

import { NOTE_ID_PATTERN } from '@/utilities/note-id'

import { isNoteSecret } from './note-access'

type ClaimEntry = { id: string; secret: unknown }

/** The `notes` of a claim request body, or `null` when the body is not `{ notes: [{ id, secret }, ...] }`. */
const parseClaim = (data: unknown): ClaimEntry[] | null => {
  const notes = data && typeof data === 'object' ? (data as { notes?: unknown }).notes : undefined
  if (!Array.isArray(notes) || notes.length === 0 || notes.length > NOTE_CLAIM_MAX) {
    return null
  }
  const entries: ClaimEntry[] = []
  for (const entry of notes) {
    const id = entry && typeof entry === 'object' ? (entry as { id?: unknown }).id : undefined
    if (typeof id !== 'string' || !NOTE_ID_PATTERN.test(id)) {
      return null
    }
    entries.push({ id, secret: (entry as { secret?: unknown }).secret })
  }
  return entries
}

/**
 * `POST /api/notes/claim`: moves guest notes into the logged-in user's account, like Payload's `mergeCart` endpoint
 * moves a guest cart. Body: `{ notes: [{ id, secret }] }`, at most {@link NOTE_CLAIM_MAX} notes. Each note is updated
 * only where both its id and its secret match (access is overridden because the secret is checked in the query
 * itself), and gets the user as `owner` and no secret: it is then an ordinary note of that user and the old secret no
 * longer works. Who can see it stays as it was, so a link the guest shared keeps working. A note that does not match
 * (wrong secret, already claimed, deleted) is left as it is and is `failed`. A note that matched but could not be saved
 * is in neither list: the browser forgets the secrets of the notes in both, and must keep this one to try again.
 *
 * Answers `{ claimed: string[], failed: string[] }`; 401 when nobody is logged in, 400 for a malformed body.
 */
export const claimNotesEndpoint: Endpoint = {
  method: 'post',
  path: '/claim',
  handler: async (req) => {
    const { user } = req
    if (!user) {
      return Response.json({ message: 'Log in to claim notes.' }, { status: 401 })
    }

    await addDataAndFileToRequest(req)
    const entries = parseClaim(req.data)
    if (!entries) {
      return Response.json(
        { message: `Send { notes: [{ id, secret }] } with 1 to ${NOTE_CLAIM_MAX} notes.` },
        { status: 400 },
      )
    }

    const claimed: string[] = []
    const failed: string[] = []
    for (const { id, secret } of entries) {
      if (claimed.includes(id) || failed.includes(id)) {
        continue
      }
      if (!isNoteSecret(secret)) {
        failed.push(id)
        continue
      }
      // One update matching id AND secret: a note claimed in the meantime no longer matches, so it keeps its owner
      const { docs, errors } = await req.payload.update({
        collection: 'notes',
        data: { owner: user.id, secret: null },
        depth: 0,
        overrideAccess: true,
        req,
        where: { and: [{ id: { equals: id } }, { secret: { equals: secret } }] },
      })
      // Payload reports a note it could not save here instead of throwing: not claimed, but still the guest's
      if (errors.length) continue
      ;(docs.length ? claimed : failed).push(id)
    }
    return Response.json({ claimed, failed })
  },
}
