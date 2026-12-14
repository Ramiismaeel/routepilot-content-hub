import { describe, expect, it } from 'vitest'
import { formatStoryblokDate } from '../app/utils/date'
import { describeStoryblokError, storyblokErrorStatus } from '../app/utils/errors'
import { resolvedStories } from '../app/utils/relations'

describe('storyblokErrorStatus', () => {
  it('keeps 404 and maps every other failure to 502', () => {
    expect(storyblokErrorStatus({ message: 'Not found', status: 404 })).toBe(404)
    expect(storyblokErrorStatus({ message: 'Unauthorized', status: 401 })).toBe(502)
    expect(storyblokErrorStatus(new TypeError('fetch failed'))).toBe(502)
    expect(storyblokErrorStatus(undefined)).toBe(502)
  })
})

describe('describeStoryblokError', () => {
  it('reports status and API message, or a network error', () => {
    expect(describeStoryblokError({ message: 'Unauthorized', status: 401 })).toBe(
      '401 Unauthorized',
    )
    expect(describeStoryblokError(new TypeError('fetch failed'))).toBe(
      'network error: fetch failed',
    )
    expect(describeStoryblokError(undefined)).toBe('undefined')
  })
})

describe('resolvedStories', () => {
  it('keeps resolved story objects and drops unresolved UUIDs', () => {
    const story = { uuid: 'a', full_slug: 'products/a', content: { name: 'A' } }
    expect(resolvedStories([story, 'b-uuid-not-resolved'])).toEqual([story])
    expect(resolvedStories(undefined)).toEqual([])
  })
})

describe('formatStoryblokDate', () => {
  it('formats Storyblok datetime values and rejects invalid ones', () => {
    expect(formatStoryblokDate('2026-12-01 09:30')).toBe('1 December 2026')
    expect(formatStoryblokDate('2026-12-01 09:30', 'de-DE')).toBe('1. Dezember 2026')
    expect(formatStoryblokDate('')).toBeNull()
    expect(formatStoryblokDate('not a date')).toBeNull()
  })
})
