import type { z } from 'zod'
import { apiErrorSchema, type ErrorCode } from '@routepilot/shared'

/**
 * The API's error codes, plus two the browser can only detect on its own side:
 *   NETWORK_ERROR:    no answer, or an error page from infrastructure in front
 *                     of the API (proxy 502/504) instead of our error envelope.
 *   INVALID_RESPONSE: an answer that does not match the shared contract.
 */
export type ClientErrorCode = ErrorCode | 'NETWORK_ERROR' | 'INVALID_RESPONSE'

export class ApiClientError extends Error {
  readonly code: ClientErrorCode
  /** HTTP status, or null when no response arrived. */
  readonly status: number | null
  /** Server request id for support, from the error envelope. */
  readonly requestId: string | undefined
  /** Seconds from the `retry-after` header of a 429. */
  readonly retryAfterSeconds: number | undefined

  constructor(init: {
    code: ClientErrorCode
    status: number | null
    message: string
    requestId?: string | undefined
    retryAfterSeconds?: number | undefined
  }) {
    super(init.message)
    this.name = 'ApiClientError'
    this.code = init.code
    this.status = init.status
    this.requestId = init.requestId
    this.retryAfterSeconds = init.retryAfterSeconds
  }
}

export interface RequestOptions {
  signal?: AbortSignal
  /** Test seam; defaults to the browser's fetch. */
  fetch?: typeof fetch
}

/**
 * GET a same-origin API path and validate the body against a shared schema.
 *
 * The browser sends the HttpOnly session cookie by itself (same origin, so
 * `credentials: 'same-origin'`); this code never sees a token. Every failure
 * becomes an ApiClientError, except an abort, which is rethrown unchanged so
 * callers can ignore requests they cancelled on purpose.
 */
export async function getJson<S extends z.ZodType>(
  path: string,
  schema: S,
  options: RequestOptions = {},
): Promise<z.output<S>> {
  const doFetch = options.fetch ?? fetch
  let response: Response
  try {
    response = await doFetch(path, {
      headers: { accept: 'application/json' },
      credentials: 'same-origin',
      signal: options.signal ?? null,
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new ApiClientError({
      code: 'NETWORK_ERROR',
      status: null,
      message: 'The API could not be reached.',
    })
  }

  const body: unknown = await response.json().catch(() => undefined)

  if (!response.ok) throw toClientError(response, body)

  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    throw new ApiClientError({
      code: 'INVALID_RESPONSE',
      status: response.status,
      message: `Unexpected response from ${path}.`,
    })
  }
  return parsed.data
}

function toClientError(response: Response, body: unknown): ApiClientError {
  const retryAfter = Number(response.headers.get('retry-after'))
  const retryAfterSeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined

  const envelope = apiErrorSchema.safeParse(body)
  if (envelope.success) {
    const { code, message, requestId } = envelope.data.error
    return new ApiClientError({
      code,
      status: response.status,
      message,
      requestId,
      retryAfterSeconds,
    })
  }

  // Not our envelope: something in front of the API answered (dev proxy with
  // the API stopped, hosting timeout). A 401 or 429 still means what it says.
  const code: ClientErrorCode =
    response.status === 401
      ? 'UNAUTHENTICATED'
      : response.status === 429
        ? 'RATE_LIMITED'
        : response.status >= 500
          ? 'NETWORK_ERROR'
          : 'INVALID_RESPONSE'
  return new ApiClientError({
    code,
    status: response.status,
    message: `HTTP ${response.status}`,
    retryAfterSeconds,
  })
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}
