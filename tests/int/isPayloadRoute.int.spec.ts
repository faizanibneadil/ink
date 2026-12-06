import type { SanitizedConfig } from 'payload'
import { describe, expect, it } from 'vitest'

import { getReservedSlugs } from '@/utilities/isPayloadRoute'

// The parts of a sanitized Payload config these helpers read (Payload 4.0.0-beta.7 defaults for `admin.routes`).
const makeConfig = (views: Record<string, unknown> = {}) =>
  ({
    admin: {
      components: { views },
      routes: {
        account: '/account',
        createFirstUser: '/create-first-user',
        forgot: '/forgot',
        inactivity: '/logout-inactivity',
        login: '/login',
        logout: '/logout',
        reset: '/reset',
        unauthorized: '/unauthorized',
      },
    },
    collections: [
      { slug: 'users', auth: { tokenExpiration: 7200 } },
      { slug: 'notes', auth: false },
    ],
  }) as unknown as SanitizedConfig

const config = makeConfig()

describe('getReservedSlugs', () => {
  it('contains every Payload first segment plus api/_next', () => {
    const reserved = getReservedSlugs(config)
    for (const slug of [
      'account', 'collections', 'create-first-user', 'forgot', 'globals', 'login', 'logout',
      'logout-inactivity', 'reset', 'unauthorized', 'api', '_next',
    ]) {
      expect(reserved.has(slug), slug).toBe(true)
    }
    expect(reserved.has('my-note')).toBe(false)
  })

  it('adds the fixed first segment of custom views, never a param-only path', () => {
    const withViews = makeConfig({
      reports: { Component: 'x', path: '/reports/:id' },
      exactView: { Component: 'x', exact: true, path: '/stats' },
      param: { Component: 'x', path: '/:slug' },
      dashboard: { Component: 'x' }, // built-in override: no path
    })
    const reserved = getReservedSlugs(withViews)
    expect(reserved.has('reports')).toBe(true)
    expect(reserved.has('stats')).toBe(true)
    expect(reserved.has(':slug')).toBe(false)
  })
})
