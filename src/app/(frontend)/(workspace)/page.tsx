import { NoteDocument } from '@/components/Frontend/NotePage'

// The brand comes from the database (the Settings global), so the page is rendered per request, not at build time
export const dynamic = 'force-dynamic'

/**
 * The home page: the "Getting started" note. Nothing is stored until the visitor changes it; the first change saves it
 * as a new note (a guest's in this browser) and the URL becomes that note's, /n/<id> (NoteDocument).
 */
export default function HomePage() {
  return <NoteDocument editable guest={false} note={null} />
}
