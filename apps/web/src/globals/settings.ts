import type { GlobalConfig } from 'payload'

import { isAdminUser } from '@/collections/Users'

export const Settings: GlobalConfig = {
  slug: 'settings',
  versions: false,
  access: {
    read: () => true,
    // By role, never by username: a member can change their own username (users: admin or self)
    update: ({ req }) => isAdminUser(req.user),
  },
  fields: [
    {
      type: 'group',
      fields: [
        {
          type: 'row',
          fields: [
            {
              type: 'upload',
              name: 'logo',
              label: 'Site Logo',
              relationTo: 'media',
            },
            {
              type: 'upload',
              name: 'icon',
              label: 'Site Icon',
              relationTo: 'media',
            },
          ],
        },
      ],
    },
  ],
}
