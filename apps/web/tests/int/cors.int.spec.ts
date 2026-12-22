import { beforeAll, describe, expect, it } from 'vitest'

import { NOTE_SECRET_HEADER } from '@/constants'

/*
 * CORS for sites that embed @ink/editor (CORS_ORIGINS, src/payload.config.ts): they may call the API from the
 * browser, guest note secret header included; any other origin gets no CORS headers.
 */

const ORIGIN = 'http://localhost:3000'
const PLAYGROUND = 'http://playground.test'

type Handler = (req: Request, ctx: { params: Promise<{ slug: string[] }> }) => Promise<Response>
let OPTIONS: Handler
let GET: Handler

beforeAll(async () => {
  // Read once when the config loads (this file's own module graph)
  process.env.CORS_ORIGINS = `${PLAYGROUND}/, http://other.test`
  const { default: config } = await import('@/payload.config')
  const routes = await import('@payloadcms/next/routes')
  OPTIONS = routes.REST_OPTIONS(config) as Handler
  GET = routes.REST_GET(config) as Handler
})

const call = (handler: () => Handler, method: string, origin: string) =>
  handler()(
    new Request(new URL('/api/notes?limit=1', ORIGIN), {
      headers: { Origin: origin, 'Access-Control-Request-Headers': NOTE_SECRET_HEADER },
      method,
    }),
    { params: Promise.resolve({ slug: ['notes'] }) },
  )

describe('CORS for @ink/editor sites', () => {
  it('lets a CORS_ORIGINS site send the guest note secret header', async () => {
    const res = await call(() => OPTIONS, 'OPTIONS', PLAYGROUND)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(PLAYGROUND)
    expect(res.headers.get('Access-Control-Allow-Headers')?.toLowerCase()).toContain(
      NOTE_SECRET_HEADER,
    )
    const get = await call(() => GET, 'GET', PLAYGROUND)
    expect(get.headers.get('Access-Control-Allow-Origin')).toBe(PLAYGROUND)
  })

  it('still allows the site itself', async () => {
    const res = await call(() => GET, 'GET', ORIGIN)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
  })

  it('gives any other origin no CORS headers', async () => {
    const res = await call(() => GET, 'GET', 'https://evil.test')
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })
})
