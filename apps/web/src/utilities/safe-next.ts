/**
 * Where to go after logging in: `next` when it is a path on this site (starts with one `/`, no scheme, no
 * backslash), otherwise the home page. So a login never sends anyone to another site.
 */
export const safeNext = (next: unknown): string =>
  typeof next === 'string' && /^\/(?![/\\])/.test(next) && !next.includes('\\') ? next : '/'
