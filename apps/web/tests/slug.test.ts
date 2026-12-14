import { describe, expect, it } from 'vitest'
import { isRoutableSlug, storySlugFromParams } from '../app/utils/slug'

describe('storySlugFromParams', () => {
  it('maps the root route to home', () => {
    expect(storySlugFromParams(undefined)).toBe('home')
    expect(storySlugFromParams([])).toBe('home')
    expect(storySlugFromParams('')).toBe('home')
  })

  it('joins nested segments and lowercases them', () => {
    expect(storySlugFromParams(['Products', 'fleet-manager'])).toBe('products/fleet-manager')
  })
})

describe('isRoutableSlug', () => {
  it('hides global/* on the live site but shows it in preview', () => {
    expect(isRoutableSlug('global/settings', false)).toBe(false)
    expect(isRoutableSlug('global/settings', true)).toBe(true)
    expect(isRoutableSlug('globally-connected', false)).toBe(true)
    expect(isRoutableSlug('products/x', false)).toBe(true)
  })
})
