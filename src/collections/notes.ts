import { CollectionConfig } from "payload";

import { COVER_POSITION_DEFAULT, COVER_POSITION_MAX, COVER_POSITION_MIN } from "@/utilities/note-header";
import { slugifyNote, validateNoteSlug } from "@/utilities/note-slug";

/** The image types the Media collection accepts (src/collections/Media.ts). */
const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'] as const;

/**
 * Only images the Media collection accepts can be a note's cover or icon (checked by Payload on the server too, not
 * only in the picker). An exact list, not "image/*": an SVG uploaded before Media was limited to images stays refused.
 */
const imagesOnly = { mimeType: { in: [...ACCEPTED_IMAGE_TYPES] } }

export const Notes: CollectionConfig = {
    slug: "notes",
    admin: {
        // Notes have no title field: the slug names them in the admin
        useAsTitle: "slug",
        // Grid / card views show the note's icon
        useAsThumbnail: "icon",
    },
    access: {
        // Anyone can read a note (`/<slug>` shows it to guests). Changing notes needs a login.
        create: ({ req }) => Boolean(req.user),
        delete: ({ req }) => Boolean(req.user),
        read: () => true,
        update: ({ req }) => Boolean(req.user),
    },
    versions: false,
    fields: [{
        // UI field: shows a component in the admin, stores nothing (src/components/PayloadComponents/NoteField.tsx)
        type: "ui",
        name: "note",
        admin: {
            components: {
                Field: "@/components/PayloadComponents/NoteField#NoteField",
            },
        },
    }, {
        // Native Payload slug field (unique + indexed), typed by hand. Slugs that are Payload admin
        // routes get a `-note` suffix (see src/utilities/note-slug.ts).
        name: "slug",
        type: "slug",
        slugify: slugifyNote,
        validate: validateNoteSlug,
    }, {
        // Page header: wide cover photo + icon
        name: "cover",
        type: "upload",
        relationTo: "media",
        filterOptions: imagesOnly,
        admin: { position: "sidebar" },
    }, {
        // Vertical position of the cover photo (CSS `object-position: center <n>%`), set by "Reposition"
        name: "coverPosition",
        type: "number",
        defaultValue: COVER_POSITION_DEFAULT,
        min: COVER_POSITION_MIN,
        max: COVER_POSITION_MAX,
        admin: {
            position: "sidebar",
            description: "Vertical position of the cover photo, 0 (top) to 100 (bottom).",
            step: 1,
        },
    }, {
        name: "icon",
        type: "upload",
        relationTo: "media",
        filterOptions: imagesOnly,
        admin: { position: "sidebar" },
    }]
}