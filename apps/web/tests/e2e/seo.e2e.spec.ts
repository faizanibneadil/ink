import { type APIRequestContext, expect, test } from '@playwright/test'

import { createNoteSeeder, FIXTURE_IMAGES } from '../helpers/seedNotes'

/*
 * What search engines and link previews are told, in the HTML the server sends (no scripts): the site's own pages may
 * be found, and no note, whether Private, Link or Public.
 */

const BASE = 'http://localhost:3000'
const RUN = Date.now().toString(36)
const seed = createNoteSeeder()
test.afterAll(() => seed.cleanup())

const NOINDEX = '<meta name="robots" content="noindex"/>'
const html = async (request: APIRequestContext, path: string) => {
  const response = await request.get(`${BASE}${path}`)
  expect(response.status()).toBe(200)
  const body = await response.text()
  return { body, head: body.slice(0, body.indexOf('</head>')) }
}

test('no note may be in search engines, and its page tells nothing of it', async ({ request }) => {
  const cover = await seed.media(FIXTURE_IMAGES.cover, `Seo cover ${RUN}`)
  const sitemap = await (await request.get(`${BASE}/sitemap.xml`)).text()
  for (const visibility of ['private', 'link', 'public'] as const) {
    const slug = `seo-${visibility}-${RUN}`
    const { id } = await seed.note(`Seo ${visibility} ${RUN}`, {
      cover: cover.id,
      slug,
      visibility,
    })
    const { body, head } = await html(request, `/${id}`)
    expect(head).toContain(NOINDEX)
    expect(head).toContain('<title>Note | Ink</title>')
    expect(head).not.toContain('og:')
    expect(body).not.toContain(`Seo ${visibility}`)
    expect(body).not.toContain(cover.filename!)

    const old = await request.get(`${BASE}/${slug}`, { maxRedirects: 0 })
    expect(old.status()).toBe(308)
    expect(old.headers().location).toContain(`/${id}`)
    const data = await request.get(`${BASE}/api/notes/${id}`)
    expect(data.headers()['x-robots-tag']).toBe('noindex')
  }
  expect((await request.get(`${BASE}/AAAAAAAAAAA`)).status()).toBe(404)
  expect((await request.get(new URL(cover.url!, BASE).href)).headers()['x-robots-tag']).toBe(
    'noindex',
  )
  expect(sitemap.match(/<loc>[^<]*/g)).toEqual(
    ['/', '/about', '/privacy', '/terms'].map((path) => `<loc>${BASE}${path}`),
  )
})

test('the site’s own pages: one address, a share picture, an icon; search and login stay out', async ({
  request,
}) => {
  for (const path of ['/', '/about', '/privacy', '/terms']) {
    const { body, head } = await html(request, path)
    expect(head).toContain(`<link rel="canonical" href="${BASE}${path === '/' ? '' : path}"/>`)
    expect(head).toContain(`<meta property="og:image" content="${BASE}/og.png"/>`)
    expect(head).toContain('<meta name="description"')
    expect(head).toContain('<link rel="icon"')
    expect(body).toContain('<h1')
    expect(body).not.toContain(NOINDEX)
  }
  expect((await html(request, '/')).body).toContain('"@type":"WebSite"')
  for (const path of ['/login', '/search', '/search?q=anything']) {
    expect((await html(request, path)).head).toContain(NOINDEX)
  }

  for (const path of ['/og.png', '/favicon.ico']) {
    expect((await request.get(`${BASE}${path}`)).status()).toBe(200)
  }
  expect(await (await request.get(`${BASE}/robots.txt`)).text()).toContain(
    `Sitemap: ${BASE}/sitemap.xml`,
  )
  expect((await request.get(BASE)).headers()['critical-ch']).toBeUndefined()
  expect((await request.get(`${BASE}/payload/login`)).headers()['critical-ch']).toBeDefined()
})

test('copies of the site on workers.dev stay out of search engines', async ({ request }) => {
  const robots = async (host: string) =>
    (await request.get(BASE, { headers: { host } })).headers()['x-robots-tag']
  expect(await robots('ink-v2-ink.example.workers.dev')).toBe('noindex')
  expect(await robots('ink.devslix.com')).toBeUndefined()
})
