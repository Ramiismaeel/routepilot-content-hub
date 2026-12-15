import { describe, expect, it } from 'vitest'
import { ApiClientError } from './client'
import { describeError } from './describe-error'

const apiError = (code: ApiClientError['code'], extra: Partial<ApiClientError> = {}) =>
  new ApiClientError({ code, status: 500, message: 'server text', ...extra })

describe('describeError', () => {
  it('names the wait from retry-after', () => {
    expect(describeError(apiError('RATE_LIMITED', { retryAfterSeconds: 30 })).detail).toContain(
      '30 seconds',
    )
  })

  it('never shows the server message, but keeps the request id', () => {
    const description = describeError(apiError('INTERNAL_ERROR', { requestId: 'req-9' }))
    expect(JSON.stringify(description)).not.toContain('server text')
    expect(description.requestId).toBe('req-9')
  })

  it('does not offer a retry that cannot help', () => {
    expect(describeError(apiError('FORBIDDEN')).retryable).toBe(false)
    expect(describeError(apiError('UPSTREAM_ERROR')).retryable).toBe(true)
  })

  it('handles errors that are not from the API client', () => {
    expect(describeError(new Error('boom')).title).toBe('Something went wrong')
  })
})
