import { describe, expect, it } from 'vitest'
import type { MultilinkFieldValue } from '@routepilot/content-model'
import { navigationItems, resolveLink } from '../app/utils/links'

const base = { fieldtype: 'multilink', id: '', url: '', cached_url: '' } as const
const link = (value: Record<string, unknown>) => ({ ...base, ...value }) as MultilinkFieldValue

describe('resolveLink', () => {
  it('returns null for empty links', () => {
    expect(resolveLink(undefined)).toBeNull()
    expect(resolveLink(link({ linktype: 'story' }))).toBeNull()
    expect(resolveLink(link({ linktype: 'url' }))).toBeNull()
  })

  it('maps story links to internal paths, home to /', () => {
    expect(resolveLink(link({ linktype: 'story', cached_url: 'products/fleet' }))).toEqual({
      href: '/products/fleet',
      external: false,
    })
    expect(resolveLink(link({ linktype: 'story', cached_url: 'home' }))?.href).toBe('/')
    expect(resolveLink(link({ linktype: 'story', cached_url: '/contact/' }))?.href).toBe('/contact')
  })

  it('keeps anchors and new-tab targets on story links', () => {
    const result = resolveLink(
      link({ linktype: 'story', cached_url: 'contact', anchor: 'form', target: '_blank' }),
    )
    expect(result).toEqual({ href: '/contact#form', external: false, target: '_blank' })
  })

  it('marks URL and email links as external', () => {
    expect(resolveLink(link({ linktype: 'url', url: 'https://example.com' }))).toEqual({
      href: 'https://example.com',
      external: true,
    })
    expect(resolveLink(link({ linktype: 'email', email: 'hello@routepilot.eu' }))?.href).toBe(
      'mailto:hello@routepilot.eu',
    )
  })
})

describe('resolveLink with site-relative URLs', () => {
  it('treats /path as internal but //host as external', () => {
    expect(resolveLink(link({ linktype: 'url', url: '/products' }))).toEqual({
      href: '/products',
      external: false,
    })
    expect(resolveLink(link({ linktype: 'url', url: '//evil.example' }))?.external).toBe(true)
  })
})

describe('navigationItems', () => {
  it('drops entries without a usable link', () => {
    const items = navigationItems([
      { label: 'Products', link: link({ linktype: 'story', cached_url: 'products' }) },
      { label: 'Broken', link: link({ linktype: 'story' }) },
    ])
    expect(items).toEqual([{ label: 'Products', link: { href: '/products', external: false } }])
    expect(navigationItems(null)).toEqual([])
  })
})
