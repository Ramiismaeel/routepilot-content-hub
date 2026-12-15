import { describe, expect, it } from 'vitest'
import { oauthEndpoints, regionOfSpace } from '../src/adapters/storyblok-oauth/endpoints.js'

describe('regionOfSpace', () => {
  it.each([
    // New-style ids encode the region in bits 48-52 (1 = EU). Real EU space id shape.
    [297199924606612, 'eu'],
    // Legacy ranges.
    [123456, 'eu'],
    [1_500_000, 'us'],
    [2_500_000, 'ca'],
    [3_500_000, 'ap'],
  ])('maps %d to %s', (spaceId, region) => {
    expect(regionOfSpace(spaceId)).toBe(region)
  })

  it('does not support China (shares the EU range, other hosts)', () => {
    expect(regionOfSpace(6 * 2 ** 48 + 1)).toBeUndefined()
  })
})

describe('oauthEndpoints', () => {
  it('uses app.storyblok.com for authorize and the regional API host for tokens', () => {
    const endpoints = oauthEndpoints()
    expect(endpoints.authorizeUrl).toBe('https://app.storyblok.com/oauth/authorize')
    expect(endpoints.tokenUrl('eu')).toBe('https://api.storyblok.com/oauth/token')
    expect(endpoints.tokenUrl('us')).toBe('https://api-us.storyblok.com/oauth/token')
    expect(endpoints.userInfoUrl('ca')).toBe('https://api-ca.storyblok.com/oauth/user_info')
    expect(endpoints.userInfoUrl('ap')).toBe('https://api-ap.storyblok.com/oauth/user_info')
  })

  it('points everything at the local stand-in when overridden', () => {
    const endpoints = oauthEndpoints('http://127.0.0.1:4010')
    expect(endpoints.authorizeUrl).toBe('http://127.0.0.1:4010/oauth/authorize')
    expect(endpoints.tokenUrl('us')).toBe('http://127.0.0.1:4010/oauth/token')
  })
})
