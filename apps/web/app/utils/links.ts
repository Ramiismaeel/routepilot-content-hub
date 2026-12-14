import type { MultilinkFieldValue } from '@routepilot/content-model'

export interface ResolvedLink {
  href: string
  external: boolean
  target?: '_blank'
}

/**
 * Turns a Storyblok multilink value into something a template can render.
 * Returns null for empty links so templates can simply `v-if` on the result.
 *
 * Story links use `cached_url` (the story's full slug) rather than `url`, which
 * is only filled when links are resolved. `home` maps to `/`.
 */
export function resolveLink(link: MultilinkFieldValue | null | undefined): ResolvedLink | null {
  if (!link) return null
  const target = link.target === '_blank' ? ('_blank' as const) : undefined

  switch (link.linktype) {
    case 'story': {
      const slug = (link.cached_url || link.url || '').replace(/^\/+|\/+$/g, '')
      if (!slug) return null
      const path = slug === 'home' ? '/' : `/${slug}`
      const anchor = typeof link.anchor === 'string' && link.anchor ? `#${link.anchor}` : ''
      return { href: `${path}${anchor}`, external: false, ...(target ? { target } : {}) }
    }
    case 'email': {
      const email = 'email' in link && link.email ? link.email : link.url
      return email ? { href: `mailto:${email}`, external: true } : null
    }
    case 'url':
    case 'asset': {
      const href = link.url || link.cached_url
      if (!href) return null
      // A site-relative URL ("/products") points at a route of this app, such as a
      // listing page that is code, not a story: keep client-side navigation.
      const external = !(href.startsWith('/') && !href.startsWith('//'))
      return { href, external, ...(target ? { target } : {}) }
    }
    default:
      return null
  }
}

/** Maps navigation link blocks to label + resolved link, dropping entries without a target. */
export function navigationItems(
  items: readonly { label: string; link?: MultilinkFieldValue | null }[] | null | undefined,
): { label: string; link: ResolvedLink }[] {
  return (items ?? []).flatMap((item) => {
    const link = resolveLink(item.link)
    return link ? [{ label: item.label, link }] : []
  })
}
