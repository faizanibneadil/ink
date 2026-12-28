import { type APIRequestContext, expect, test } from '@playwright/test'

import { createNoteSeeder, FIXTURE_IMAGES } from '../helpers/seedNotes'

/*
 * What search engines and link previews are told, in the HTML the server sends (no scripts): only Public notes may be
 * found, and nothing of a Link or Private note is given away.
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

test('only a Public note may be in search engines, with its title and cover', async ({ request }) => {
  const cover = await seed.media(FIXTURE_IMAGES.cover, `Seo cover ${RUN}`)
  const notes = Object.fromEntries(
    await Promise.all(
      (['private', 'link', 'public'] as const).map(async (visibility) => [
        visibility,
        await seed.note(`Seo ${visibility} ${RUN}`, { cover: cover.id, slug: `seo-${visibility}-${RUN}`, visibility }),
      ]),
    ),
  )
  const sitemap = await (await request.get(`${BASE}/sitemap.xml`)).text()

  const open = await html(request, `/${notes.public.id}`)
  expect(open.head).toContain(`<title>Seo public ${RUN} | Ink</title>`)
  expect(open.head).toContain(`<link rel="canonical" href="${BASE}/${notes.public.id}"/>`)
  expect(open.head).toContain(`<meta property="og:image" content="${new URL(cover.url!, BASE).href}"/>`)
  expect(open.body).not.toContain(NOINDEX)
  expect(sitemap).toContain(`${BASE}/${notes.public.id}<`)

  for (const visibility of ['private', 'link']) {
    const { body, head } = await html(request, `/${notes[visibility].id}`)
    expect(head).toContain(NOINDEX)
    expect(body).not.toContain(`Seo ${visibility}`)
    expect(body).not.toContain(cover.filename!)
    expect(sitemap).not.toContain(notes[visibility].id)
  }

  const old = await request.get(`${BASE}/seo-public-${RUN}`, { maxRedirects: 0 })
  expect(old.status()).toBe(308)
  expect(old.headers().location).toContain(`/${notes.public.id}`)
  const data = await request.get(`${BASE}/api/notes/${notes.link.id}`)
  expect(data.headers()['x-robots-tag']).toBe('noindex')
})

test('the site’s own pages: one address, a share picture, an icon; results and login stay out', async ({ request }) => {
  await seed.note(`Seo listed ${RUN}`, { visibility: 'public' })
  for (const path of ['/', '/about', '/privacy', '/terms', '/search']) {
    const { body, head } = await html(request, path)
    expect(head).toContain(`<link rel="canonical" href="${BASE}${path === '/' ? '' : path}"/>`)
    expect(head).toContain(`<meta property="og:image" content="${BASE}/og.png"/>`)
    expect(head).toContain('<meta name="description"')
    expect(head).toContain('<link rel="icon"')
    expect(body).toContain('<h1')
    expect(body).not.toContain(NOINDEX)
  }
  expect((await html(request, '/')).body).toContain('"@type":"WebSite"')
  for (const path of ['/login', '/search?q=anything', '/search?page=900']) {
    expect((await html(request, path)).head).toContain(NOINDEX)
  }

  for (const path of ['/og.png', '/favicon.ico']) {
    expect((await request.get(`${BASE}${path}`)).status()).toBe(200)
  }
  expect(await (await request.get(`${BASE}/robots.txt`)).text()).toContain(`Sitemap: ${BASE}/sitemap.xml`)
  expect((await request.get(BASE)).headers()['critical-ch']).toBeUndefined()
  expect((await request.get(`${BASE}/payload/login`)).headers()['critical-ch']).toBeDefined()
})

test('copies of the site on workers.dev stay out of search engines', async ({ request }) => {
  const robots = async (host: string) =>
    (await request.get(BASE, { headers: { host } })).headers()['x-robots-tag']
  expect(await robots('ink-v2-ink.example.workers.dev')).toBe('noindex')
  expect(await robots('ink.devslix.com')).toBeUndefined()
})
