import type { CookieSerializeOptions } from '@fastify/cookie'

export interface CookieConfig {
  sessionName: string
  transactionName: string
  options: CookieSerializeOptions
}

/**
 * Cookie names and attributes, derived from where the app is served.
 *
 * HTTPS (any deployed environment) — the Space App runs inside Storyblok's
 * iframe, so from the browser's point of view our cookie is a third-party cookie:
 *   - SameSite=None: otherwise the browser does not send it inside the iframe.
 *   - Secure: required by browsers for SameSite=None.
 *   - Partitioned (CHIPS): Chrome's replacement for third-party cookies. The
 *     cookie is stored per top-level site (app.storyblok.com), so it is only
 *     usable when our app is embedded there, never as a cross-site tracker.
 *   - __Host- prefix: the browser rejects the cookie unless it is Secure,
 *     Path=/ and has no Domain, so a sibling subdomain cannot overwrite it.
 *   - HttpOnly: JavaScript (including injected script) cannot read the id.
 *
 * http://localhost (development only, enforced in env.ts) — everything is
 * same-site and not embedded, so SameSite=Lax without Secure works, and the
 * __Host- prefix is not allowed without Secure.
 */
export function cookieConfig(appBaseUrl: string): CookieConfig {
  const secure = new URL(appBaseUrl).protocol === 'https:'
  const prefix = secure ? '__Host-' : ''
  return {
    sessionName: `${prefix}rp_sid`,
    transactionName: `${prefix}rp_tx`,
    options: secure
      ? { path: '/', httpOnly: true, secure: true, sameSite: 'none', partitioned: true }
      : { path: '/', httpOnly: true, secure: false, sameSite: 'lax' },
  }
}
