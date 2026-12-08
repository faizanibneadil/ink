import { getPayload, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { Icon } from '@/graphics/icon/icon'
import { Logo } from '@/graphics/logo/logo'
import config from '@/payload.config'
import type { Media } from '@/payload-types'
import { getSiteSettings } from '@/utilities/getSiteSettings'

/*
 * The site logo and icon from the Settings global, as getSiteSettings returns them and as the admin's Logo and Icon
 * (src/graphics) render them. Real local D1 + R2.
 */

// 1×1 PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const RUN = `brand-int-${Date.now()}`

let payload: Payload
let previous: { icon: number | null; logo: number | null }
const media: Media[] = []

const idOf = (value: unknown): number | null =>
  value && typeof value === 'object' ? (value as { id: number }).id : ((value as number | null) ?? null)

const setBrand = (data: { icon: number | null; logo: number | null }) =>
  payload.updateGlobal({ data, overrideAccess: true, slug: 'settings' })

const render = async (component: () => Promise<React.ReactElement | null>) => {
  const element = await component()
  return element ? renderToStaticMarkup(element) : ''
}

describe('Site brand (Settings global)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    const settings = await payload.findGlobal({ depth: 0, slug: 'settings' })
    previous = { icon: idOf(settings.icon), logo: idOf(settings.logo) }
    for (const name of ['logo', 'icon']) {
      media.push(
        await payload.create({
          collection: 'media',
          data: { alt: `${RUN} ${name}` },
          file: { data: PNG, mimetype: 'image/png', name: `${RUN}-${name}.png`, size: PNG.length },
          overrideAccess: true,
        }),
      )
    }
  })

  afterAll(async () => {
    await setBrand(previous)
    for (const doc of media) await payload.delete({ collection: 'media', id: doc.id, overrideAccess: true })
  })

  it('returns no images when none are set, and the admin shows only the name', async () => {
    await setBrand({ icon: null, logo: null })
    expect(await getSiteSettings()).toEqual({ icon: null, logo: null })
    expect(await render(Icon)).toBe('')
    const logo = await render(Logo)
    expect(logo).toContain('Ink')
    expect(logo).not.toContain('<img')
  })

  it('returns the logo and icon (url + alt), and the admin renders them', async () => {
    const [logo, icon] = media
    await setBrand({ icon: icon.id, logo: logo.id })
    expect(await getSiteSettings()).toEqual({
      icon: { alt: icon.alt, url: icon.url },
      logo: { alt: logo.alt, url: logo.url },
    })
    expect(await render(Icon)).toContain(`src="${icon.url}"`)
    expect(await render(Icon)).toContain(`alt="${icon.alt}"`)
    expect(await render(Logo)).toContain(`src="${logo.url}"`)
  })
})
