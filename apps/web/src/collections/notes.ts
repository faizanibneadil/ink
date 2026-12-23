import { randomBytes } from 'node:crypto'

import {
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
  type CollectionBeforeValidateHook,
  type CollectionConfig,
  type FieldAccess,
  type FieldHook,
  type PayloadRequest,
} from 'payload'

import {
  ACCEPTED_IMAGE_TYPES,
  COVER_POSITION_DEFAULT,
  COVER_POSITION_MAX,
  COVER_POSITION_MIN,
  NOTE_CONTENT_MAX_BYTES,
  NOTE_CONTENT_TOO_LARGE_MESSAGE,
  NOTE_SLUG_MAX_LENGTH,
  NOTE_SLUG_RESERVED,
  NOTE_TITLE_MAX_LENGTH,
  NOTE_VISIBILITIES,
} from '@/constants'
import { slugFromTitle, slugifyNote, slugifyText } from '@/utilities/note-slug'

import {
  hasNoteLink,
  hasNoteSecretAccess,
  isAdmin,
  isGuest,
  isLoggedIn,
  isOwner,
  isPublicNote,
  newNoteSecret,
  or,
} from './note-access'
import { noteBySlugEndpoint } from './note-by-slug'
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
const ownerOrGuestSecret: CollectionBeforeChangeHook = ({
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
    data.visibility = 'private'
    req.context.newNoteSecret = secret
  }

  return data
}

/**
 * A user can only put their own uploads on a note (Media's `read` access, which checks the cover and icon on every
 * save), but the ones already there stay valid, e.g. a cover an admin picked for them.
 */
const keepNoteImages: CollectionBeforeValidateHook = ({ data, originalDoc, req }) => {
  req.context.noteImages ??= [originalDoc?.cover, originalDoc?.icon]
    .map((media) => (media && typeof media === 'object' ? media.id : media))
    .filter(Boolean)
  return data
}

/** Where `noteSlug` leaves the slug it picked for the slug field's own hook (`useNoteSlug`) to apply. */
const NOTE_SLUG_CONTEXT = 'noteSlug'

/** Whether `slug` is free: not reserved and not used by any other note (every note, whatever the caller may read). */
const isSlugFree = async ({ id, req, slug }: { id?: number | string; req: PayloadRequest; slug: string }) => {
  if (NOTE_SLUG_RESERVED.includes(slug)) return false
  const { totalDocs } = await req.payload.count({
    collection: 'notes',
    overrideAccess: true,
    req,
    where:
      id === undefined
        ? { slug: { equals: slug } }
        : { and: [{ slug: { equals: slug } }, { id: { not_equals: id } }] },
  })
  return totalDocs === 0
}

/**
 * A free slug from `base`: `base`, then `base-2` and `base-3`, then `base` with a short random ending (cut so the
 * whole slug stays within NOTE_SLUG_MAX_LENGTH), so any number of notes can share a title.
 */
const uniqueNoteSlug = async ({ base, id, req }: { base: string; id?: number | string; req: PayloadRequest }) => {
  for (const slug of [base, `${base}-2`, `${base}-3`]) {
    if (await isSlugFree({ id, req, slug })) return slug
  }
  const stem = base.slice(0, NOTE_SLUG_MAX_LENGTH - 5).replace(/[-_]+$/g, '') || 'note'
  let slug = stem
  for (let attempt = 0; attempt < 5; attempt++) {
    slug = `${stem}-${randomBytes(4).readUInt32BE(0).toString(36).slice(-4).padStart(4, '0')}`
    if (await isSlugFree({ id, req, slug })) return slug
  }
  return slug
}

/**
 * A note's slug follows its title (the first line of text, sent by the website on every save): it is made from the
 * title on create and again whenever the title changes, so the note lives at `/<slug>`. A slug typed by hand (admin,
 * API, MCP) wins over the title: the slug field cleans it up and checks it is free. Picked against every note, not only
 * the ones the caller may read, so a guest never gets a slug that another guest's note already has.
 *
 * While a note is shared (Link or Public) a new title leaves the slug as it is, so the link people have keeps working.
 */
const noteSlug: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  const stored = typeof originalDoc?.slug === 'string' ? originalDoc.slug : undefined
  const typed = typeof data.slug === 'string' ? data.slug : undefined
  if (typed && typed !== stored && slugifyText(typed)) {
    return data
  }
  const title = typeof data.title === 'string' ? data.title : undefined
  const titleChanged = title !== undefined && (operation === 'create' || title !== originalDoc?.title)
  const shared = originalDoc?.visibility === 'link' || originalDoc?.visibility === 'public'
  if (stored && (!titleChanged || shared)) {
    return data
  }
  const slug = await uniqueNoteSlug({ base: slugFromTitle(title ?? ''), id: originalDoc?.id, req })
  req.context[NOTE_SLUG_CONTEXT] = slug
  return data
}

/** The slug field's last `beforeChange` hook: applies the slug `noteSlug` picked, over Payload's own. */
const useNoteSlug: FieldHook = ({ context, value }) => {
  const slug = context[NOTE_SLUG_CONTEXT]
  if (typeof slug !== 'string') return value
  delete context[NOTE_SLUG_CONTEXT]
  return slug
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
   * A note is read by its owner (or the holder of a guest note's secret); by everyone once it is Public; and by whoever
   * opens its link while it is Link (GET /api/notes/by-slug/:slug). A user changes and deletes only their own notes, an admin every note
   * (a note with no owner: admins only), and the holder of a guest note's secret only that note.
   */
  access: {
    create: or(isAdmin, isLoggedIn, isGuest),
    delete: or(isAdmin, isOwner, hasNoteSecretAccess),
    read: or(isAdmin, isOwner, hasNoteSecretAccess, isPublicNote, hasNoteLink),
    update: or(isAdmin, isOwner, hasNoteSecretAccess),
  },
  // POST /api/notes/claim: a logged-in user takes over the guest notes made in this browser (./note-claim.ts)
  // GET /api/notes/by-slug/:slug: the note at a link (./note-by-slug.ts)
  endpoints: [claimNotesEndpoint, noteBySlugEndpoint],
  hooks: {
    afterChange: [returnNewSecret],
    beforeChange: [ownerOrGuestSecret, noteSlug],
    beforeValidate: [keepNoteImages],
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
      // Native Payload slug field (unique + indexed). Made from the title (`noteSlug` above), or typed by hand and
      // cleaned up by src/utilities/note-slug.ts. The note's page is `/<slug>`.
      name: 'slug',
      type: 'slug',
      slugify: slugifyNote,
      hooks: { beforeChange: [useNoteSlug] },
    },
    {
      // "Who can see" in Share. An account is needed to share: a guest note stays Private until it is claimed.
      name: 'visibility',
      type: 'select',
      defaultValue: 'private',
      index: true,
      options: [...NOTE_VISIBILITIES],
      access: {
        create: ({ req }) => Boolean(req.user),
        update: ({ req }) => Boolean(req.user),
      },
      admin: { position: 'sidebar' },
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
