'use client'
import '@fontsource-variable/geist-mono'
import '@fontsource-variable/ibm-plex-sans'
import '@fontsource-variable/source-sans-3'
import './NoteField.css'

import { type NoteBlock, NoteEditor } from '@ink/editor'
import { useDocumentInfo, useField, useTheme } from '@payloadcms/ui'
import type { JSONFieldClientProps } from 'payload'

/** Links to other notes open on this site. There is no `#` menu here: it would list the admin's own notes. */
const NOTE_LINKS = { noteUrl: (id: string) => `/${encodeURIComponent(id)}` }

/**
 * The field of a note's `content` in the admin (src/collections/notes.ts): the website's note editor instead of
 * Payload's JSON box. Changes go into Payload's form, so they are saved with its Save button.
 */
export const NoteField = ({ path, readOnly }: JSONFieldClientProps) => {
  const { formInitializing, setValue, value } = useField<NoteBlock[] | null>({ path })
  const { hasSavePermission, id } = useDocumentInfo()
  const { theme } = useTheme()

  return (
    <div
      className={`field-type note-field ${theme}`}
      data-testid="note-field"
      // The editor's own forms (a link, an image's address) are inside Payload's: sending one must not save the note
      onSubmit={(event) => event.stopPropagation()}
    >
      {/* The editor reads its content once, so it waits for the form to have it */}
      {!formInitializing && (
        <NoteEditor
          editable={hasSavePermission && !readOnly}
          initialContent={value}
          key={id}
          noteLinks={NOTE_LINKS}
          onChange={setValue}
          theme={theme}
          toolbarSlotId="no-note-toolbar"
        />
      )}
    </div>
  )
}
