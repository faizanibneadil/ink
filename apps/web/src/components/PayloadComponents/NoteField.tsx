'use client'
import type { UIFieldClientProps } from 'payload'

/**
 * Placeholder for the `note` UI field of the notes collection (src/collections/notes.ts). A UI field stores nothing:
 * this only shows in the admin edit view until the real note editor is built.
 */
export const NoteField = ({ path }: UIFieldClientProps) => {
  return (
    <div className="field-type" data-testid="note-field" data-path={path}>
      <p>Note editor coming soon.</p>
    </div>
  )
}
