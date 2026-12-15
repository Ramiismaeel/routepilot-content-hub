import { describe, expect, it } from 'vitest'
import { contentAuditQuerySchema, storiesQuerySchema, storyIdParamsSchema } from './content.js'

describe('storiesQuerySchema', () => {
  it('trims the search term and rejects an empty one', () => {
    expect(storiesQuerySchema.parse({ search: '  fleet ' }).search).toBe('fleet')
    expect(storiesQuerySchema.safeParse({ search: '   ' }).success).toBe(false)
  })
})

describe('contentAuditQuerySchema', () => {
  it('applies pagination defaults and leaves filters optional', () => {
    expect(contentAuditQuerySchema.parse({})).toEqual({ page: 1, perPage: 25 })
  })

  it.each([{ locale: 'german' }, { status: 'broken' }, { contentType: 'Page Type' }])(
    'rejects %j',
    (query) => {
      expect(contentAuditQuerySchema.safeParse(query).success).toBe(false)
    },
  )

  it('accepts locale, status and content type', () => {
    expect(
      contentAuditQuerySchema.parse({
        locale: 'de',
        status: 'incomplete',
        contentType: 'case_study',
      }),
    ).toMatchObject({ locale: 'de', status: 'incomplete', contentType: 'case_study' })
  })
})

describe('storyIdParamsSchema', () => {
  it('turns a positive integer string into a number', () => {
    expect(storyIdParamsSchema.parse({ storyId: '251821548254975' })).toEqual({
      storyId: 251821548254975,
    })
  })

  it.each(['0', '-1', '1e3', 'abc', '12345678901234567'])('rejects %s', (storyId) => {
    expect(storyIdParamsSchema.safeParse({ storyId }).success).toBe(false)
  })
})
