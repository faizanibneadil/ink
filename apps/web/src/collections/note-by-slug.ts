import type { Endpoint } from 'payload'

/**
 * `GET /api/notes/by-slug/:slug`: the note a link opens, with its cover and icon, or 404 when there is none the visitor
 * may read. The one way to read someone else's "Link" note (`hasNoteLink` in ./note-access.ts).
 */
export const noteBySlugEndpoint: Endpoint = {
  method: 'get',
  path: '/by-slug/:slug',
  handler: async (req) => {
    const slug = String(req.routeParams?.slug ?? '')
    req.context.linkSlug = slug
    req.context.noteImages = true
    const { docs } = await req.payload.find({
      collection: 'notes',
      depth: 1,
      limit: 1,
      overrideAccess: false,
      pagination: false,
      req,
      where: { slug: { equals: slug } },
    })
    return docs[0]
      ? Response.json(docs[0])
      : Response.json({ message: 'Not found' }, { status: 404 })
  },
}
