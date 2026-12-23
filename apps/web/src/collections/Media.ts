import type { Access, AccessResult, CollectionAfterDeleteHook, CollectionBeforeOperationHook, CollectionConfig } from 'payload'

import { createFolderField, createTagField, ValidationError } from 'payload'

import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_BYTES, NOTE_MEDIA_FIELDS, TOO_LARGE_MESSAGE } from '@/constants'

import { isAdminUser } from './Users'

const adminOnly: Access = ({ req }) => isAdminUser(req.user)

/**
 * A deleted file is no longer a note's cover / icon. On D1 the foreign key (`ON DELETE set null`) already does this;
 * local SQLite does not enforce foreign keys, so without this hook a note would keep the id of a file that is gone.
 * The fields are independent, so their updates run concurrently instead of one after the other.
 */
const clearNoteReferences: CollectionAfterDeleteHook = async ({ id, req }) => {
  await Promise.all(
    NOTE_MEDIA_FIELDS.map((field) =>
      req.payload.update({
        collection: 'notes',
        data: { [field]: null },
        depth: 0,
        overrideAccess: true,
        req,
        where: { [field]: { equals: id } },
      }),
    ),
  )
}

/**
 * Refuses files over 10 MB on every create / update that carries a file (REST, admin, local API), before anything is
 * stored. The file type is checked by Payload itself (`upload.mimeTypes` below), from the file's content.
 */
const limitFileSize: CollectionBeforeOperationHook = ({ args, req }) => {
  const file = req.file
  if (!file) return args
  const size = typeof file.size === 'number' ? file.size : (file.data?.length ?? 0)
  if (size > MAX_IMAGE_BYTES) {
    throw new ValidationError({ errors: [{ message: TOO_LARGE_MESSAGE, path: 'file' }] }, req.t)
  }
  return args
}

export const Media: CollectionConfig = {
  slug: 'media',
  hooks: {
    afterDelete: [clearNoteReferences],
    beforeOperation: [limitFileSize],
  },
  /*
   * The files themselves are open to anyone who has their address (note covers and icons, the site's logo). The list of
   * them is not, it would show the pictures of Private notes: a user finds only the files they uploaded, and
   * `noteImages` in the request's context opens a note's own cover and icon, by id (./notes.ts) or all that come with
   * it (`true`, ./note-by-slug.ts). Users upload (the default for `create`); only admins change or delete a file.
   */
  access: {
    delete: adminOnly,
    read: ({ isReadingStaticFile, req }): AccessResult => {
      const { noteImages } = req.context ?? {}
      if (isReadingStaticFile || noteImages === true || isAdminUser(req.user)) return true
      if (!req.user) return false
      return {
        or: [
          { 'createdBy.value': { equals: req.user.id } },
          { id: { in: Array.isArray(noteImages) ? noteImages : [] } },
        ],
      }
    },
    update: adminOnly,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    createFolderField({ relationTo: 'folders' }),
    createTagField({ relationTo: 'tags' }),
  ],
  upload: {
    // Images only, for everyone (admins too). Payload checks the file's content, not only its name / declared type,
    // so a renamed file is refused as well. SVG is not allowed (it can carry scripts). See ACCEPTED_IMAGE_TYPES in src/constants.ts
    mimeTypes: [...ACCEPTED_IMAGE_TYPES],
  },
}
