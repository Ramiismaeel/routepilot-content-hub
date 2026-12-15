import { ApiClientError } from './client'

export interface ErrorDescription {
  title: string
  detail: string
  /** Whether a "Try again" button makes sense. */
  retryable: boolean
  requestId?: string | undefined
}

/**
 * Turns any failure into text for editors. Messages are fixed strings chosen
 * by code; the server's message is not shown, so nothing unexpected (or
 * attacker-influenced) ends up in the UI.
 */
export function describeError(error: unknown): ErrorDescription {
  if (!(error instanceof ApiClientError)) {
    return {
      title: 'Something went wrong',
      detail: 'An unexpected error occurred in the app. Reload it and try again.',
      retryable: true,
    }
  }
  const requestId = error.requestId
  switch (error.code) {
    case 'RATE_LIMITED':
      return {
        title: 'Too many requests',
        detail: error.retryAfterSeconds
          ? `The audit is limited to protect the space's Management API budget. Try again in ${error.retryAfterSeconds} seconds.`
          : "The audit is limited to protect the space's Management API budget. Try again in a minute.",
        retryable: true,
        requestId,
      }
    case 'UPSTREAM_ERROR':
      return {
        title: 'Storyblok did not answer',
        detail: 'The Management API failed or timed out. Try again in a moment.',
        retryable: true,
        requestId,
      }
    case 'SERVICE_UNAVAILABLE':
      return {
        title: 'Service unavailable',
        detail: 'The RoutePilot API cannot reach its session storage. Try again in a moment.',
        retryable: true,
        requestId,
      }
    case 'FORBIDDEN':
      return {
        title: 'No access',
        detail: 'Your Storyblok role cannot read the content of this space.',
        retryable: false,
        requestId,
      }
    case 'NOT_FOUND':
      return {
        title: 'Story not found',
        detail: 'It may have been deleted or moved. Reload the list.',
        retryable: false,
        requestId,
      }
    case 'UNAUTHENTICATED':
      return {
        title: 'Signed out',
        detail: 'Your session ended. Sign in again to continue.',
        retryable: false,
        requestId,
      }
    case 'NETWORK_ERROR':
      return {
        title: 'API unreachable',
        detail: 'The RoutePilot API could not be reached or did not answer in time.',
        retryable: true,
        requestId,
      }
    case 'VALIDATION_ERROR':
    case 'BAD_REQUEST':
    case 'INVALID_RESPONSE':
      // Contract mismatch between app and API: a deployment or code problem.
      return {
        title: 'App and API disagree',
        detail: 'The request or the response did not match the expected format. Reload the app.',
        retryable: true,
        requestId,
      }
    case 'INTERNAL_ERROR':
      return {
        title: 'Server error',
        detail: 'The API failed unexpectedly. If it keeps happening, report the request id.',
        retryable: true,
        requestId,
      }
  }
}
