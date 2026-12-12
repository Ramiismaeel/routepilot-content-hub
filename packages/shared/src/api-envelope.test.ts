import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { apiErrorSchema, apiSuccessSchema } from './api-envelope.js'

describe('apiSuccessSchema', () => {
  const schema = apiSuccessSchema(z.object({ id: z.number() }))

  it('accepts data with pagination meta', () => {
    const result = schema.safeParse({ data: { id: 1 }, meta: { page: 1, perPage: 25, total: 3 } })
    expect(result.success).toBe(true)
  })

  it('rejects a payload that does not match the data schema', () => {
    expect(schema.safeParse({ data: { id: 'x' } }).success).toBe(false)
  })

  it('rejects invalid pagination values', () => {
    expect(
      schema.safeParse({ data: { id: 1 }, meta: { page: 0, perPage: 25, total: 3 } }).success,
    ).toBe(false)
  })
})

describe('apiErrorSchema', () => {
  it('accepts a known error code', () => {
    const result = apiErrorSchema.safeParse({
      error: { code: 'NOT_FOUND', message: 'Route not found', requestId: 'req-1' },
    })
    expect(result.success).toBe(true)
  })

  it('rejects an unknown error code', () => {
    const result = apiErrorSchema.safeParse({
      error: { code: 'TEAPOT', message: 'x', requestId: 'req-1' },
    })
    expect(result.success).toBe(false)
  })
})
