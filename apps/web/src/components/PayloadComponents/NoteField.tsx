'use client'
import '@fontsource-variable/geist-mono'
import '@fontsource-variable/ibm-plex-sans'
import '@fontsource-variable/source-sans-3'
import './NoteField.css'

import { type NoteBlock, NoteEditor } from '@ink/editor'
import { useDocumentInfo, useField, useTheme } from '@payloadcms/ui'

/**
 * The `note` UI field of the notes collection (src/collections/notes.ts): the website's note editor on the note's
 * `content` (BlockNote's JSON). Changes go into Payload's form, so they are saved with its Save button.
 */
export const NoteField = () => {
  const { formInitializing, setValue, value } = useField<NoteBlock[] | null>({ path: 'content' })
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
          editable={hasSavePermission}
          initialContent={value}
          key={id}
          onChange={setValue}
          theme={theme}
          toolbarSlotId="no-note-toolbar"
        />
      )}
    </div>
  )
}
