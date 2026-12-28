import { getPayload } from 'payload'
import { expect, it } from 'vitest'

import config from '@/payload.config'

/* How notes show up in the admin. */

it('admin: the title names a note, and the note editor is the field of `content`, with no second field', async () => {
  const payload = await getPayload({ config: await config })
  const notes = payload.collections.notes.config
  expect(notes.admin.useAsTitle).toBe('title')
  const content = notes.flattenedFields.find(({ name }) => name === 'content')
  expect(content?.type).toBe('json')
  expect(content?.admin?.components?.Field).toContain('#NoteField')
  expect(notes.fields.some(({ type }) => type === 'ui')).toBe(false)
})
