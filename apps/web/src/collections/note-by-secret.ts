import type { Endpoint } from 'payload'

import { NOTE_SECRET_HEADER } from '@/constants'

import { isNoteSecret } from './note-access'

/**
 * `GET /api/notes/by-secret`: `{ id }` of the guest note whose secret is in the `x-ink-note-secret` header, `null` when
 * there is none. For browsers that stored a guest note under the number it had before ids were short texts
 * (`upgradeGuestNotes` in @ink/editor): the secret is all they still have in common with the server.
 */
export const noteBySecretEndpoint: Endpoint = {
  method: 'get',
  path: '/by-secret',
  handler: async (req) => {
    const secret = req.headers.get(NOTE_SECRET_HEADER)
    if (!isNoteSecret(secret)) return Response.json({ id: null })
    const { docs } = await req.payload.find({
      collection: 'notes',
      depth: 0,
      limit: 1,
      overrideAccess: true, // the secret is checked in the query itself
      pagination: false,
      req,
      select: {},
      where: { secret: { equals: secret } },
    })
    return Response.json({ id: docs[0]?.id ?? null })
  },
}
