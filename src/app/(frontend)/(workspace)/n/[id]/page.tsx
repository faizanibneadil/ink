import { NotePage } from '@/components/Frontend/NotePage'

// Rendered per request, like the rest of the workspace (its layout reads the brand from the database)
export const dynamic = 'force-dynamic'

/**
 * A note, at `/n/<id>`. The note itself is loaded in the browser (NotePage), never here: a guest note can only be read
 * with its secret, which lives in the visitor's browser alone. An id that is not a positive whole number shows the
 * "doesn't exist" state without asking the server.
 */
export default async function NoteRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const noteId = /^[1-9]\d{0,15}$/.test(id) ? Number(id) : null

  const valid = noteId !== null && Number.isSafeInteger(noteId)
  return <NotePage id={valid ? noteId : null} key={id} />
}
