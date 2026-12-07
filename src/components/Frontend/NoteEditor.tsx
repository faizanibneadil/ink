'use client'
import dynamic from 'next/dynamic'

/**
 * The note editor, loaded in the browser only: BlockNote (ProseMirror) needs the DOM, so it is not rendered on the
 * server. Until it loads, an empty area of about its height keeps the page from jumping.
 */
export const NoteEditor = dynamic(() => import('./Editor'), {
  loading: () => <div aria-busy="true" aria-label="Loading the editor" className="min-h-80" />,
  ssr: false,
})
