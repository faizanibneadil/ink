import type { Access, AccessResult, CollectionBeforeOperationHook, CollectionConfig } from 'payload'

import { createFolderField, createTagField, ValidationError } from 'payload'

import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_BYTES, TOO_LARGE_MESSAGE } from '@/constants'

import { isAdminUser } from './Users'

const adminOnly: Access = ({ req }) => isAdminUser(req.user)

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
    beforeOperation: [limitFileSize],
  },
  /*
   * The files themselves are open to anyone who has their address (the site's logo and icon). The list of them is
   * not: a user finds only the files they uploaded. Users upload (the default for `create`); only admins change or
   * delete a file.
   */
  access: {
    delete: adminOnly,
    read: ({ isReadingStaticFile, req }): AccessResult => {
      if (isReadingStaticFile || isAdminUser(req.user)) return true
      return req.user ? { 'createdBy.value': { equals: req.user.id } } : false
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
