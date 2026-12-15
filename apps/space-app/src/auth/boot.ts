import { authErrorReasonSchema, type AuthErrorReason } from '@routepilot/shared'

/** Space plugins return to Storyblok here, which re-opens them inside the iframe. */
export const STORYBLOK_APP_REDIRECT = 'https://app.storyblok.com/oauth/app_redirect'
export const LOGIN_URL = '/api/auth/start'
/** A second 401 within this window after a login means the cookie was not kept. */
export const LOGIN_LOOP_WINDOW_MS = 60_000
export const LOGIN_ATTEMPT_KEY = 'rp_login_attempt_at'

export type BootStep =
  | { kind: 'redirect-to-storyblok' }
  | { kind: 'auth-error'; reason: AuthErrorReason }
  | { kind: 'check-session' }

/**
 * Decides what the Space App does on load, before any API call.
 *
 * 1. Opened as a top-level page (after the OAuth callback, or by a bookmark):
 *    go back to Storyblok, which shows us inside its iframe again. Skipped in
 *    local development, where there is no Storyblok around the app.
 * 2. The API redirected here with ?auth_error=: show it. Never retry
 *    automatically, or a permanent error becomes an endless redirect loop.
 */
export function firstStep(input: {
  isTopLevel: boolean
  isDev: boolean
  search: string
}): BootStep {
  if (input.isTopLevel && !input.isDev) return { kind: 'redirect-to-storyblok' }

  const raw = new URLSearchParams(input.search).get('auth_error')
  if (raw !== null) {
    const parsed = authErrorReasonSchema.safeParse(raw)
    return { kind: 'auth-error', reason: parsed.success ? parsed.data : 'login_failed' }
  }
  return { kind: 'check-session' }
}

export type AfterSessionStep = { kind: 'start-login' } | { kind: 'cookie-blocked' }

/**
 * After GET /api/session answered 401: start a login, unless we already did
 * moments ago. Then the browser did not keep our cookie (third-party cookies
 * blocked, e.g. Safari), and another login would only loop.
 */
export function afterUnauthenticated(lastAttemptAt: number | null, now: number): AfterSessionStep {
  if (lastAttemptAt !== null && now - lastAttemptAt < LOGIN_LOOP_WINDOW_MS) {
    return { kind: 'cookie-blocked' }
  }
  return { kind: 'start-login' }
}

const messages: Record<AuthErrorReason, string> = {
  access_denied: 'Access was not granted. The app needs read access to this space.',
  invalid_state: 'The sign-in took too long or was started in another tab. Please try again.',
  invalid_callback: 'Storyblok sent an incomplete sign-in response. Please try again.',
  unsupported_region: 'This space is in a region the app does not support.',
  space_mismatch: 'The sign-in did not match this space. Please try again.',
  token_rejected: 'Storyblok did not accept the sign-in. Please try again.',
  storyblok_unavailable: 'Storyblok could not be reached. Please try again in a moment.',
  login_failed: 'Sign-in failed. Please try again.',
}

export function authErrorMessage(reason: AuthErrorReason): string {
  return messages[reason]
}
