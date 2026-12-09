import {
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
  type CollectionConfig,
  type FieldAccess,
  getUniqueFieldValue,
} from 'payload'

import {
  ACCEPTED_IMAGE_TYPES,
  COVER_POSITION_DEFAULT,
  COVER_POSITION_MAX,
  COVER_POSITION_MIN,
  NOTE_CONTENT_MAX_BYTES,
  NOTE_CONTENT_TOO_LARGE_MESSAGE,
  NOTE_TITLE_MAX_LENGTH,
} from '@/constants'
import { slugifyNote, slugifyText } from '@/utilities/note-slug'

import {
  hasNoteSecretAccess,
  isAdmin,
  isGuest,
  isLoggedIn,
  isNotGuestNote,
  isOwner,
  newNoteSecret,
  or,
} from './note-access'
import { claimNotesEndpoint } from './note-claim'
import { isAdminUser } from './Users'

/**
 * Only images the Media collection accepts can be a note's cover or icon (checked by Payload on the server too, not
 * only in the picker). An exact list, not "image/*": an SVG uploaded before Media was limited to images stays refused.
 */
const imagesOnly = { mimeType: { in: [...ACCEPTED_IMAGE_TYPES] } }

/**
 * A note's content is BlockNote's document (`editor.document`): an array of blocks, at most NOTE_CONTENT_MAX_BYTES of
 * JSON. Empty is allowed (a note that was never written in).
 */
const validateContent = (value: unknown): string | true => {
  if (value === null || value === undefined) {
    return true
  }
  if (!Array.isArray(value)) {
    return 'The note content must be a list of blocks.'
  }
  if (new TextEncoder().encode(JSON.stringify(value)).byteLength > NOTE_CONTENT_MAX_BYTES) {
    return NOTE_CONTENT_TOO_LARGE_MESSAGE
  }
  return true
}

const adminOnlyField: FieldAccess = ({ req }) => isAdminUser(req.user)

/**
 * On create: a note created by a logged-in user belongs to that user (an admin may pick another owner in the admin).
 * A note created over REST or GraphQL by a visitor who is not logged in is a guest note: it gets a random secret,
 * sent back once in the create response (`returnNewSecret`). Local API calls with no user are trusted server code
 * (seeds, tests, migrations), not guests: their notes are ordinary notes with no owner.
 */
const ownerOrGuestSecret: CollectionBeforeChangeHook = async ({
  collection,
  data,
  operation,
  req,
}) => {
  if (operation !== 'create') {
    return data
  }
  if (req.user) {
    data.owner ??= req.user.id
  } else if (req.payloadAPI !== 'local') {
    const secret = newNoteSecret()
    data.owner = null
    data.secret = secret
    req.context.newNoteSecret = secret
  }

  // A note with no usable slug gets Payload's fallback (`note-1`, `note-2`, ...). Payload dedupes the fallback with
  // the caller's access, so a guest or user cannot see other guests' notes and would be handed a slug that is already
  // taken: pick it here, against every note.
  const typed =
    typeof data.slug === 'string'
      ? await slugifyNote({ data, req, valueToSlugify: data.slug })
      : undefined
  if (!typed) {
    const singular = collection.labels?.singular
    data.slug = await getUniqueFieldValue({
      collection: collection.slug,
      field: 'slug',
      overrideAccess: true,
      req,
      startIndex: 1,
      value:
        slugifyText(typeof singular === 'string' ? singular : collection.slug) || collection.slug,
    })
  }
  return data
}

/**
 * Sends a new guest note's secret back in the create response, the only time it leaves the server (the `secret`
 * field itself is never readable). Payload's carts do this in `afterRead`; Ink does it in `afterChange` of the create,
 * so the secret cannot end up on another note read during the same request (e.g. the slug's uniqueness check).
 */
const returnNewSecret: CollectionAfterChangeHook = ({ doc, operation, req }) => {
  const secret = req.context.newNoteSecret
  if (operation !== 'create' || typeof secret !== 'string') {
    return doc
  }
  delete req.context.newNoteSecret
  return { ...doc, secret }
}

export const Notes: CollectionConfig = {
  slug: 'notes',
  admin: {
    // The title comes from the note's first block (set by the website on every save); notes without one show their id
    useAsTitle: 'title',
    defaultColumns: ['title', 'slug', 'owner', 'updatedAt'],
    // Grid / card views show the note's icon
    useAsThumbnail: 'icon',
  },
  /*
   * Rules in ./note-access.ts. Anyone can create a note; a visitor who is not logged in creates a guest note.
   * Every note except guest notes is public. A user changes and deletes only their own notes, an admin every note
   * (a note with no owner: admins only), and the holder of a guest note's secret only that note.
   */
  access: {
    create: or(isAdmin, isLoggedIn, isGuest),
    delete: or(isAdmin, isOwner, hasNoteSecretAccess),
    read: or(isAdmin, isOwner, hasNoteSecretAccess, isNotGuestNote),
    update: or(isAdmin, isOwner, hasNoteSecretAccess),
  },
  // POST /api/notes/claim: a logged-in user takes over the guest notes made in this browser (./note-claim.ts)
  endpoints: [claimNotesEndpoint],
  hooks: {
    afterChange: [returnNewSecret],
    beforeChange: [ownerOrGuestSecret],
  },
  versions: false,
  fields: [
    {
      // Set by the website from the note's first block on every save ("Untitled" when it is empty). The slug keeps
      // the value it was created with.
      name: 'title',
      type: 'text',
      maxLength: NOTE_TITLE_MAX_LENGTH,
    },
    {
      // BlockNote's document (the array from `editor.document`), written by the website's note page. Hidden from the
      // admin's edit view, which shows the `note` placeholder below instead.
      name: 'content',
      type: 'json',
      validate: validateContent,
      admin: { hidden: true },
    },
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
