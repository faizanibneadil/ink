import type { SanitizedConfig } from 'payload'

/*
 * Note slugs that are the first segment of a Payload admin route (`login`, `collections`, custom views ...).
 *
 * Notes used to be shown at `/<slug>`, next to the Payload admin, which then lived at `/`. The admin now lives at
 * `/payload` (src/app/(payload)) and the website has its own route group (src/app/(frontend)), but slugs keep
 * avoiding these names: src/collections/note-slug.ts and the `add_user_role` migration use this list.
 * Everything is read from the Payload config, so `admin.routes` overrides and custom views are picked up on their own.
 */

/** Route prefixes Payload always renders (`/collections/...`, `/globals/...`). */
const ADMIN_ROUTE_SEGMENTS = ['collections', 'globals'] as const

/** Paths outside the Payload admin that a note slug must never use. */
const NON_ADMIN_RESERVED_SEGMENTS = ['api', '_next'] as const

const firstSegment = (path: string | undefined): string | undefined =>
  path?.split('/').filter(Boolean)[0]

/** `config.admin.routes` as `{ key: firstSegment }`, e.g. `{ login: 'login', reset: 'reset' }`. */
const getAdminRouteSegments = (config: SanitizedConfig): Record<string, string> => {
  const segments: Record<string, string> = {}
  for (const [key, route] of Object.entries(config.admin?.routes ?? {})) {
    const segment = typeof route === 'string' ? firstSegment(route) : undefined
    if (segment) {
      segments[key] = segment
    }
  }
  return segments
}

/** Custom views from `config.admin.components.views` that have their own path (built-in overrides have none). */
const getCustomViews = (config: SanitizedConfig) =>
  Object.values(config.admin?.components?.views ?? {}).filter(
    (view): view is NonNullable<typeof view> & { path: `/${string}` } =>
      Boolean(view && typeof view.path === 'string' && view.path !== '/'),
  )

/** First URL segments of the Payload admin (plus `api` and `_next`), which a note slug never uses. */
export const getReservedSlugs = (config: SanitizedConfig): Set<string> => {
  const reserved = new Set<string>([
    ...Object.values(getAdminRouteSegments(config)),
    ...ADMIN_ROUTE_SEGMENTS,
    ...NON_ADMIN_RESERVED_SEGMENTS,
  ])
  for (const view of getCustomViews(config)) {
    const segment = firstSegment(view.path)
    // A view like `/:slug` has no fixed first segment; it matches everything and cannot be reserved.
    if (segment && !segment.startsWith(':')) {
      reserved.add(segment.toLowerCase())
    }
  }
  return reserved
}
