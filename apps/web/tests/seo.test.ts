import { describe, expect, it } from 'vitest'
import type { AssetFieldValue } from '@routepilot/content-model'
import { buildSeo, seoFieldsFromContent } from '../app/utils/seo'

const asset = (filename: string) =>
  ({ fieldtype: 'asset', id: 1, alt: null, filename }) as AssetFieldValue
const base = { siteName: 'RoutePilot', siteUrl: 'https://routepilot.eu/', path: '/products/fleet' }

describe('buildSeo', () => {
  it('uses the SEO fields when they are set', () => {
    const seo = buildSeo({
      ...base,
      content: {
        seo_title: 'Fleet software',
        seo_description: 'Track every truck.',
        og_image: asset('a.jpg'),
      },
      fallbackTitle: 'Fleet Manager',
    })
    expect(seo).toEqual({
      title: 'Fleet software | RoutePilot',
      description: 'Track every truck.',
      ogImage: 'a.jpg',
      canonical: 'https://routepilot.eu/products/fleet',
      robots: 'index, follow',
    })
  })

  it('falls back to the visible title, summary and the global default image', () => {
    const seo = buildSeo({
      ...base,
      content: { seo_title: '  ', seo_description: null, og_image: null },
      fallbackTitle: 'Fleet Manager',
      fallbackDescription: 'Summary text',
      defaultOgImage: asset('default.jpg'),
    })
    expect(seo.title).toBe('Fleet Manager | RoutePilot')
    expect(seo.description).toBe('Summary text')
    expect(seo.ogImage).toBe('default.jpg')
  })

  it('omits the description instead of emitting an empty tag', () => {
    const seo = buildSeo({ ...base, content: {}, fallbackTitle: 'X' })
    expect(seo).not.toHaveProperty('description')
    expect(seo).not.toHaveProperty('ogImage')
  })

  it('respects noindex and normalises the canonical path', () => {
    const seo = buildSeo({ ...base, path: '/', content: { noindex: true }, fallbackTitle: 'Home' })
    expect(seo.robots).toBe('noindex, nofollow')
    expect(seo.canonical).toBe('https://routepilot.eu/')
  })
})

describe('seoFieldsFromContent', () => {
  it('picks SEO fields and fallbacks from any content type', () => {
    const product = seoFieldsFromContent(
      { component: 'product', name: 'Fleet Manager', summary: 'Track trucks', seo_title: '' },
      'fleet-manager',
    )
    expect(product.fallbackTitle).toBe('Fleet Manager')
    expect(product.fallbackDescription).toBe('Track trucks')
    expect(product.content.seo_title).toBeNull()

    const page = seoFieldsFromContent({ component: 'page' }, 'Contact')
    expect(page.fallbackTitle).toBe('Contact')
    expect(page.content.noindex).toBe(false)
  })
})
