import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { ApiClientError, getJson } from './client'
import { jsonResponse } from '../test-support/fixtures'

const schema = z.object({ data: z.object({ ok: z.literal(true) }) })
const fetchReturning = (response: Response) => vi.fn<typeof fetch>().mockResolvedValue(response)

async function failure(promise: Promise<unknown>): Promise<ApiClientError> {
  const error = await promise.then(
    () => {
      throw new Error('expected a failure')
    },
    (caught: unknown) => caught,
  )
  expect(error).toBeInstanceOf(ApiClientError)
  return error as ApiClientError
}

describe('getJson', () => {
  it('returns the validated body and sends only same-origin credentials', async () => {
    const fetchMock = fetchReturning(jsonResponse({ data: { ok: true } }))
    await expect(getJson('/api/x', schema, { fetch: fetchMock })).resolves.toEqual({
      data: { ok: true },
    })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/x',
      expect.objectContaining({ credentials: 'same-origin' }),
    )
  })

  it('maps the API error envelope, request id and retry-after', async () => {
    const fetchMock = fetchReturning(
      jsonResponse(
        { error: { code: 'RATE_LIMITED', message: 'Too many', requestId: 'req-1' } },
        429,
        { 'retry-after': '17' },
      ),
    )
    const error = await failure(getJson('/api/x', schema, { fetch: fetchMock }))
    expect(error).toMatchObject({
      code: 'RATE_LIMITED',
      status: 429,
      requestId: 'req-1',
      retryAfterSeconds: 17,
    })
  })

  it('treats a non-envelope 5xx (proxy, hosting timeout) as a network error', async () => {
    const fetchMock = fetchReturning(new Response('<html>Gateway Timeout</html>', { status: 504 }))
    const error = await failure(getJson('/api/x', schema, { fetch: fetchMock }))
    expect(error).toMatchObject({ code: 'NETWORK_ERROR', status: 504 })
  })

  it('keeps the meaning of a bare 401', async () => {
    const fetchMock = fetchReturning(new Response('', { status: 401 }))
    expect((await failure(getJson('/api/x', schema, { fetch: fetchMock }))).code).toBe(
      'UNAUTHENTICATED',
    )
  })

  it('rejects a 200 that does not match the contract', async () => {
    const fetchMock = fetchReturning(jsonResponse({ data: { ok: 'yes' } }))
    const error = await failure(getJson('/api/x', schema, { fetch: fetchMock }))
    expect(error).toMatchObject({ code: 'INVALID_RESPONSE', status: 200 })
  })

  it('reports a failed connection as NETWORK_ERROR', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'))
    expect((await failure(getJson('/api/x', schema, { fetch: fetchMock }))).code).toBe(
      'NETWORK_ERROR',
    )
  })

  it('rethrows an abort unchanged, so callers can ignore it', async () => {
    const controller = new AbortController()
    controller.abort()
    const abort = new DOMException('Aborted', 'AbortError')
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(abort)
    await expect(
      getJson('/api/x', schema, { fetch: fetchMock, signal: controller.signal }),
    ).rejects.toBe(abort)
  })
})
