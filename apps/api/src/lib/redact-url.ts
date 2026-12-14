/** Query parameters whose values must never reach the logs. */
const SENSITIVE_PARAMS = new Set([
  'code',
  'state',
  'code_verifier',
  'token',
  'access_token',
  'refresh_token',
  'client_secret',
])

/**
 * Replaces the values of sensitive query parameters, e.g.
 * `/api/auth/callback?code=abc&space_id=1` -> `/api/auth/callback?code=[REDACTED]&space_id=1`.
 *
 * Pino's `redact` works on object paths, not inside a URL string, so the
 * request serializer calls this instead. The OAuth callback URL carries the
 * authorization code, which is a credential until it has been exchanged.
 */
export function redactUrl(url: string): string {
  const queryStart = url.indexOf('?')
  if (queryStart === -1) return url
  const query = url
    .slice(queryStart + 1)
    .split('&')
    .map((pair) => {
      const rawKey = pair.split('=', 1)[0] ?? ''
      const key = safeDecode(rawKey).toLowerCase()
      return SENSITIVE_PARAMS.has(key) ? `${rawKey}=[REDACTED]` : pair
    })
    .join('&')
  return `${url.slice(0, queryStart)}?${query}`
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value.replaceAll('+', ' '))
  } catch {
    return value
  }
}
