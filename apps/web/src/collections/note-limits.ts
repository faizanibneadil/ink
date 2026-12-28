import { APIError, type CollectionBeforeOperationHook, type CollectionConfig } from 'payload'

/** The limiters of wrangler.jsonc (`ratelimits`), where their numbers are. */
type NoteLimiters = Pick<
  CloudflareEnv,
  'GUEST_NOTE_CREATE_LIMIT' | 'NOTE_SAVE_LIMIT' | 'USER_NOTE_CREATE_LIMIT'
>

/**
 * What stands for one visitor: the IPv4 address, or the first half (/64) of an IPv6 one, as a single connection gets
 * all the addresses under it and could use a new one for every request.
 */
export const visitorOf = (ip: string): string => {
  if (!ip.includes(':')) return ip
  const [head = '', tail] = ip.toLowerCase().split('::')
  const groups = head ? head.split(':') : []
  if (tail !== undefined) {
    const end = tail ? tail.split(':') : []
    while (groups.length + end.length < 8) groups.push('0')
    groups.push(...end)
  }
  return groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ''))
    .join(':')
}

/**
 * Limits how often notes are created and saved over REST, GraphQL and MCP, so a script cannot fill the database: with
 * a 429, before anything is read or written. Creating counts per visitor for guests and per account for users. Saving
 * counts per account too, but for guests per visitor and note: one address can be a whole classroom writing.
 *
 * Trusted server code (`overrideAccess`, as in /api/notes/claim) is not limited, nor are requests that did not come
 * through Cloudflare, which sets `cf-connecting-ip` on every one: local development and tests.
 */
const limitNotesHook =
  (limiters: NoteLimiters): CollectionBeforeOperationHook =>
  async ({ args, operation, overrideAccess, req }) => {
    if (operation !== 'create' && operation !== 'update') return
    const ip = req.headers?.get('cf-connecting-ip')
    if (overrideAccess || !ip) return

    const visitor = req.user ? `user:${req.user.id}` : `ip:${visitorOf(ip)}`
    const creating = operation === 'create'
    const limiter = !creating
      ? limiters.NOTE_SAVE_LIMIT
      : req.user
        ? limiters.USER_NOTE_CREATE_LIMIT
        : limiters.GUEST_NOTE_CREATE_LIMIT
    const id = 'id' in args ? args.id : ''
    const { success } = await limiter.limit({
      key: creating || req.user ? visitor : `${visitor}:${id}`,
    })
    if (!success) {
      throw new APIError(
        creating
          ? 'Too many new notes in a short time. Try again in a minute.'
          : 'Too many saves in a short time. Try again in a minute.',
        429,
        null,
        true,
      )
    }
  }

/** The notes collection with its limits (`limiters`: the Worker's bindings). */
export const withNoteLimits = (
  notes: CollectionConfig,
  limiters: NoteLimiters,
): CollectionConfig => ({
  ...notes,
  hooks: {
    ...notes.hooks,
    beforeOperation: [limitNotesHook(limiters), ...(notes.hooks?.beforeOperation ?? [])],
  },
})
