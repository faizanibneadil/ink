import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { User } from '@/payload-types'

/*
 * Settings global: anyone can read it, only admins (by role) can change it. A username grants nothing: a member can
 * change their own username, so it must never decide who may edit the site settings.
 */

const RUN = `settings-int-${Date.now()}`

let payload: Payload
let admin: User
let member: User

describe('Settings global access', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    admin = (await payload.create({
      collection: 'users',
      data: { email: `${RUN}-a@example.com`, password: 'test1234', role: 'admin', username: `${RUN}-a` },
      overrideAccess: true,
    })) as User
    member = (await payload.create({
      collection: 'users',
      data: { email: `${RUN}-m@example.com`, password: 'test1234', role: 'user', username: `${RUN}-m` },
      overrideAccess: true,
    })) as User
  })

  afterAll(async () => {
    await payload.delete({
      collection: 'users',
      overrideAccess: true,
      where: { id: { in: [admin.id, member.id] } },
    })
  })

  it('a guest can read the settings', async () => {
    await expect(payload.findGlobal({ overrideAccess: false, slug: 'settings' })).resolves.toBeDefined()
  })

  it('an admin can update the settings', async () => {
    await expect(
      payload.updateGlobal({ data: {}, overrideAccess: false, slug: 'settings', user: admin }),
    ).resolves.toBeDefined()
  })

  it('a member cannot update the settings, whatever their username', async () => {
    // A member may rename themselves (users: admin or self)...
    const renamed = (await payload.update({
      collection: 'users',
      data: { username: `${RUN}-superadmin` },
      id: member.id,
      overrideAccess: false,
      user: member,
    })) as User
    expect(renamed.username).toBe(`${RUN}-superadmin`)

    // ...so a member named exactly like the old hardcoded account must still be refused
    const superadminNamed = { ...renamed, username: 'superadmin' } as User
    for (const user of [renamed, superadminNamed]) {
      await expect(
        payload.updateGlobal({ data: {}, overrideAccess: false, slug: 'settings', user }),
      ).rejects.toThrow()
    }
  })

  it('a guest cannot update the settings', async () => {
    await expect(payload.updateGlobal({ data: {}, overrideAccess: false, slug: 'settings' })).rejects.toThrow()
  })
})
