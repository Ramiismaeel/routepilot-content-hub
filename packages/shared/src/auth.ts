import { z } from 'zod'

/**
 * Why a login failed. The API redirects the browser to `/?auth_error=<reason>`
 * after a failed OAuth callback; the Space App maps the reason to a message.
 * A fixed list, so nothing from the URL is ever echoed into the page.
 */
export const authErrorReasonSchema = z.enum([
  // The editor declined the consent screen.
  'access_denied',
  // state missing, expired (10 min) or different from the one we issued.
  'invalid_state',
  // code, state or space_id missing or malformed.
  'invalid_callback',
  // The space id does not map to a supported Storyblok region.
  'unsupported_region',
  // The token belongs to another space than the callback claimed.
  'space_mismatch',
  // Storyblok rejected the code (expired, reused, wrong PKCE verifier, ...).
  'token_rejected',
  // Storyblok was unreachable or answered unexpectedly.
  'storyblok_unavailable',
  // Anything else; details are in the API log under the request id.
  'login_failed',
])
export type AuthErrorReason = z.infer<typeof authErrorReasonSchema>

/**
 * State-changing requests (POST /api/auth/logout, later writes) must carry
 * this header. HTML forms and cross-site navigations cannot set custom
 * headers, and a cross-origin fetch with one needs a CORS preflight that this
 * API never approves, so the header proves the request came from our own page.
 */
export const CSRF_HEADER = 'x-routepilot-csrf'
export const CSRF_HEADER_VALUE = '1'
