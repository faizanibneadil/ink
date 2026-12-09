import type { CollectionBeforeChangeHook, CollectionConfig, FieldAccess } from 'payload'

import {
  ACCEPTED_IMAGE_TYPES,
  COVER_POSITION_DEFAULT,
  COVER_POSITION_MAX,
  COVER_POSITION_MIN,
} from '@/constants'
import { slugifyNote } from '@/utilities/note-slug'

import { isAdmin, isOwner, or } from './note-access'
import { isAdminUser } from './Users'

/**
 * Only images the Media collection accepts can be a note's cover or icon (checked by Payload on the server too, not
 * only in the picker). An exact list, not "image/*": an SVG uploaded before Media was limited to images stays refused.
 */
const imagesOnly = { mimeType: { in: [...ACCEPTED_IMAGE_TYPES] } }

const adminOnlyField: FieldAccess = ({ req }) => isAdminUser(req.user)

/** A note created by a logged-in user belongs to that user (an admin may pick another owner in the admin). */
const setOwner: CollectionBeforeChangeHook = ({ data, operation, req }) => {
  if (operation === 'create' && req.user) {
    data.owner ??= req.user.id
  }
  return data
}

export const Notes: CollectionConfig = {
  slug: 'notes',
  admin: {
    // Notes have no title field: the slug names them in the admin
    useAsTitle: 'slug',
    // Grid / card views show the note's icon
    useAsThumbnail: 'icon',
  },
  access: {
    // Anyone can read a note (`/<slug>` shows it to guests). Creating one needs a login; a user changes and deletes
    // only their own notes, an admin every note (a note with no owner: admins only). Rules in ./note-access.ts.
    create: ({ req }) => Boolean(req.user),
    delete: or(isAdmin, isOwner),
    read: () => true,
    update: or(isAdmin, isOwner),
  },
  hooks: {
    beforeChange: [setOwner],
  },
  versions: false,
  fields: [
    {
      // UI field: shows a component in the admin, stores nothing (src/components/PayloadComponents/NoteField.tsx)
      type: 'ui',
      name: 'note',
      admin: {
        components: {
          Field: '@/components/PayloadComponents/NoteField#NoteField',
        },
      },
    },
    {
      // Native Payload slug field (unique + indexed), typed by hand and cleaned up by
      // src/utilities/note-slug.ts.
      name: 'slug',
      type: 'slug',
      slugify: slugifyNote,
    },
    {
      // Page header: wide cover photo + icon
      name: 'cover',
      type: 'upload',
      relationTo: 'media',
      filterOptions: imagesOnly,
      admin: { position: 'sidebar' },
    },
    {
      // Vertical position of the cover photo (CSS `object-position: center <n>%`), set by "Reposition"
      name: 'coverPosition',
      type: 'number',
      defaultValue: COVER_POSITION_DEFAULT,
      min: COVER_POSITION_MIN,
      max: COVER_POSITION_MAX,
      admin: {
        position: 'sidebar',
        description: 'Vertical position of the cover photo, 0 (top) to 100 (bottom).',
        step: 1,
      },
    },
    {
      name: 'icon',
      type: 'upload',
      relationTo: 'media',
      filterOptions: imagesOnly,
      admin: { position: 'sidebar' },
    },
    {
      // Set on the server only (src/collections/note-access.ts); only an admin may change it.
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      index: true,
      access: {
        create: adminOnlyField,
        update: adminOnlyField,
      },
      admin: { position: 'sidebar' },
    },
    {
      // A guest note's secret (like Payload's guest cart secret): set on the server, sent back once in the create
      // response, never readable or writable through any API, the admin or MCP.
      name: 'secret',
      type: 'text',
      index: true,
      access: {
        create: () => false,
        read: () => false,
        update: () => false,
      },
      admin: { hidden: true },
    },
  ],
}
