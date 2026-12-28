import { getPayload } from 'payload'
import { expect, it } from 'vitest'

import config from '@/payload.config'

/* How notes show up in the admin. */

it('admin: the title names a note, and `note` is a UI field that stores nothing', async () => {
  const payload = await getPayload({ config: await config })
  const notes = payload.collections.notes.config
  expect(notes.admin.useAsTitle).toBe('title')
  expect(notes.fields.find((f) => 'name' in f && f.name === 'note')?.type).toBe('ui')
  expect(notes.flattenedFields.map(({ name }) => name)).not.toContain('note')
})
