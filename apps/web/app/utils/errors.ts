/**
 * Maps a Storyblok client rejection (`{ message, status, response }`) to the
 * HTTP status our page should answer with:
 *   404 from Storyblok           -> 404 (the story does not exist or is not published)
 *   anything else / no response  -> 502 (our server is fine, the content source failed)
 */
export function storyblokErrorStatus(error: unknown): 404 | 502 {
  const status =
    error && typeof error === 'object' && 'status' in error
      ? (error as { status: unknown }).status
      : undefined
  return status === 404 ? 404 : 502
}
/**
 * One log line for a failed Storyblok request: status and the API's error text
 * (e.g. "401 Unauthorized"). Never the request URL, which carries the token.
 */
export function describeStoryblokError(error: unknown): string {
  if (!error || typeof error !== 'object') return String(error)
  const { status, message } = error as { status?: unknown; message?: unknown }
  const text = typeof message === 'string' && message ? message : 'no message'
  return typeof status === 'number' && status > 0 ? `${status} ${text}` : `network error: ${text}`
}
