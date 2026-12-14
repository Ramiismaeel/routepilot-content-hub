import { describe, expect, it } from 'vitest'
import { MAX_PER_PAGE, paginationMeta, paginationQuerySchema } from './pagination.js'

describe('paginationQuerySchema', () => {
  it('applies defaults when the query is empty', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, perPage: 25 })
  })

  it('coerces query string values', () => {
    expect(paginationQuerySchema.parse({ page: '3', perPage: '50' })).toEqual({
      page: 3,
      perPage: 50,
    })
  })

  it.each([{ page: '0' }, { page: '1.5' }, { page: 'abc' }, { perPage: String(MAX_PER_PAGE + 1) }])(
    'rejects %j',
    (query) => {
      expect(paginationQuerySchema.safeParse(query).success).toBe(false)
    },
  )

  it('builds the meta block of the success envelope', () => {
    expect(paginationMeta({ page: 2, perPage: 25 }, 60)).toEqual({
      page: 2,
      perPage: 25,
      total: 60,
    })
  })
})
