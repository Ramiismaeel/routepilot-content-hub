import type { MapiStory } from '../../src/adapters/storyblok-mapi/client.js'

/**
 * Hand-written Management API stories in the shape verified from Rami's
 * space in M4 (translations as `field__i18n__de`). Small on purpose: each
 * one triggers a known audit status.
 */

let nextId = 1000

export function mapiStory(
  overrides: Partial<MapiStory> & { content: MapiStory['content'] },
): MapiStory {
  const id = overrides.id ?? nextId++
  return {
    id,
    name: `Story ${id}`,
    full_slug: `story-${id}`,
    is_folder: false,
    published: true,
    unpublished_changes: false,
    updated_at: '2026-12-14T10:00:00.000Z',
    content_type: overrides.content.component,
    ...overrides,
  }
}

/** No issues in en or de. */
export const cleanPage = (overrides: Partial<MapiStory> = {}) =>
  mapiStory({
    name: 'About us',
    full_slug: 'about',
    ...overrides,
    content: {
      _uid: 'p-clean',
      component: 'page',
      body: [],
      seo_title: 'About RoutePilot',
      seo_title__i18n__de: 'Über RoutePilot',
      seo_description: 'Route planning software for European logistics.',
      seo_description__i18n__de: 'Routenplanung für die europäische Logistik.',
    },
  })

/** Warnings only: SEO title and description missing in every locale. */
export const pageWithoutSeo = (overrides: Partial<MapiStory> = {}) =>
  mapiStory({
    name: 'Home',
    full_slug: 'home',
    ...overrides,
    content: { _uid: 'p-noseo', component: 'page', body: [] },
  })

/** Errors: a product without its required fields. */
export const emptyProduct = (overrides: Partial<MapiStory> = {}) =>
  mapiStory({
    name: 'Fleet Manager',
    full_slug: 'products/fleet-manager',
    ...overrides,
    content: { _uid: 'p-product', component: 'product', name: '', summary: '' },
  })

/** A folder: never listed with story_only, never audited. */
export const folder = (overrides: Partial<MapiStory> = {}) =>
  mapiStory({
    name: 'Products',
    full_slug: 'products',
    is_folder: true,
    ...overrides,
    content: { component: 'folder' },
  })
