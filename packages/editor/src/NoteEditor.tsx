'use client'
import { lazy, Suspense, useSyncExternalStore } from 'react'

import type { EditorProps } from './Editor'

const LazyEditor = lazy(() => import('./Editor').then(({ Editor }) => ({ default: Editor })))

const subscribeNever = () => () => {}

/** An empty area of about the editor's height, so the page does not jump while it loads. */
const Loading = () => (
  <div aria-busy="true" aria-label="Loading the editor" className="min-h-80" />
)

/**
 * The note editor, loaded in the browser only: BlockNote (ProseMirror) needs the DOM, so nothing of it is rendered on
 * the server or bundled with the page; its code loads when the editor first shows. Works in any React app (Next.js or
 * not). Same props as Editor.
 */
export const NoteEditor = (props: EditorProps) => {
  // false on the server and while hydrating, true in the browser after that
  const mounted = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  )
  if (!mounted) return <Loading />
  return (
    <Suspense fallback={<Loading />}>
      <LazyEditor {...props} />
    </Suspense>
  )
}
