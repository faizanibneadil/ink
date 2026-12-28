import { noteTitleFrom } from '@ink/editor/note-title'
import {
  APIError,
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
  type CollectionConfig,
  type FieldAccess,
} from 'payload'

import {
  NOTE_CONTENT_MAX_BYTES,
  NOTE_CONTENT_TOO_LARGE_MESSAGE,
  NOTE_SHARED_ACCESS,
  NOTE_TITLE_MAX_LENGTH,
  NOTE_VISIBILITIES,
} from '@/constants'
import { newNoteId, NOTE_ID_PATTERN } from '@/utilities/note-id'

import {
  hasNoteLink,
  hasNoteSecretAccess,
  hasNoteWriteLink,
  isAdmin,
  isGuest,
  isLoggedIn,
  isOwner,
  isPublicNote,
  managesNote,
  newNoteSecret,
  or,
} from './note-access'
import { noteBySecretEndpoint } from './note-by-secret'
import { claimNotesEndpoint } from './note-claim'
import { isAdminUser } from './Users'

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
    req.context.newNoteSecret = secret
  }

  return data
}

/**
 * The title follows the text's first block when a save changes the text and not the title, as the admin's does (its
 * form has no title). The website sends both.
 */
const titleFromContent: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  const changed =
    JSON.stringify(data.content ?? null) !== JSON.stringify(originalDoc?.content ?? null)
  if (changed && (data.title || null) === (originalDoc?.title || null)) {
    data.title = noteTitleFrom(data.content)
  }
  return data
}

/**
 * Counts the changes of a note's text (`revision`), and refuses to replace text the sender has not seen: several people
 * can write in a shared note, and each save sends all of it. The editor says which revision it started from in
 * `?revision=`; without it (the API, "Keep mine") the text is replaced.
 */
const countRevision: CollectionBeforeChangeHook = ({ data, operation, originalDoc, req }) => {
  if (operation !== 'update') return data
  if (JSON.stringify(data.content ?? null) === JSON.stringify(originalDoc.content ?? null)) return data
  const current = originalDoc.revision ?? 0
  const seen = req.query?.revision
  if (seen !== undefined && Number(seen) !== current) {
    throw new APIError('This note was changed somewhere else.', 409, null, true)
  }
  data.revision = current + 1
  return data
}

/**
 * Sends a new guest note's secret back in the create response, the only time it leaves the server (the `secret`
 * field itself is never readable). Payload's carts do this in `afterRead`; Ink does it in `afterChange` of the create,
 * so the secret cannot end up on another note read during the same request.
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
    defaultColumns: ['title', 'id', 'owner', 'updatedAt'],
  },
  /*
   * Rules in ./note-access.ts. Anyone can create a note; a visitor who is not logged in creates a guest note.
   * A note is read by its owner (or the holder of a guest note's secret); by everyone once it is Public; and by whoever
   * asks for it by its id, as its link does, while it is Link. A user changes and deletes only their own notes, an
   * admin every note (a note with no owner: admins only), and the holder of a guest note's secret only that note.
   * Whoever may open a shared note by its id may also change its text while `sharedAccess` is `write`.
   */
  access: {
    create: or(isAdmin, isLoggedIn, isGuest),
    delete: or(isAdmin, isOwner, hasNoteSecretAccess),
    read: or(isAdmin, isOwner, hasNoteSecretAccess, isPublicNote, hasNoteLink),
    update: or(isAdmin, isOwner, hasNoteSecretAccess, hasNoteWriteLink),
  },
  // POST /api/notes/claim: a logged-in user takes over the guest notes made in this browser (./note-claim.ts)
  // GET /api/notes/by-secret: a guest note's id, for browsers that know its old one (./note-by-secret.ts)
  endpoints: [claimNotesEndpoint, noteBySecretEndpoint],
  hooks: {
    afterChange: [returnNewSecret],
    beforeChange: [ownerOrGuestSecret, titleFromContent, countRevision],
  },
  versions: false,
  fields: [
    {
      // The note's address is `/<id>`. Random, so it never clashes with another note's, even one made on a device that
      // is offline: such a device may pick the id itself and send it with the note.
      name: 'id',
      type: 'text',
      required: true,
      defaultValue: () => newNoteId(),
      validate: (value: unknown) =>
        (typeof value === 'string' && NOTE_ID_PATTERN.test(value)) ||
        'A note id is 11 letters and numbers.',
      hooks: { beforeDuplicate: [() => newNoteId()] },
      access: { update: () => false },
      admin: { hidden: true },
    },
    {
      // The note's first block, set on every save of its text ("Untitled" when it is empty): by the website, or by
      // titleFromContent. Not shown in the admin's form; `disabled.field` or `hidden` would drop it from the list too.
      name: 'title',
      type: 'text',
      maxLength: NOTE_TITLE_MAX_LENGTH,
      admin: { disabled: { bulkEdit: true }, style: { display: 'none' } },
    },
    {
      // BlockNote's document (the array from `editor.document`), written by the website's note page. Hidden from the
      // admin's edit view, which shows it in the note editor (the `note` field below) instead.
      name: 'content',
      type: 'json',
      validate: validateContent,
      admin: { hidden: true },
    },
    {
      // UI field: the note editor on `content` in the admin, stores nothing itself
      // (src/components/PayloadComponents/NoteField.tsx)
      type: 'ui',
      name: 'note',
      admin: {
        components: {
          Field: '@/components/PayloadComponents/NoteField#NoteField',
        },
      },
    },
    {
      // "Who can see" in Share, for everyone who may change the note: no account needed, a guest shares too.
      name: 'visibility',
      type: 'select',
      defaultValue: 'private',
      index: true,
      options: [...NOTE_VISIBILITIES],
      access: { update: managesNote },
      admin: { position: 'sidebar' },
    },
    {
      // "What they can do" in Share: only counts while the note is Link or Public.
      name: 'sharedAccess',
      type: 'select',
      defaultValue: 'read',
      options: [...NOTE_SHARED_ACCESS],
      access: { update: managesNote },
      admin: { position: 'sidebar' },
    },
    {
      // How many times the text was changed (countRevision)
      name: 'revision',
      type: 'number',
      defaultValue: 0,
      access: { create: () => false, update: () => false },
      admin: { hidden: true },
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
