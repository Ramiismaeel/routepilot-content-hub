import { ref } from 'vue'
import {
  CSRF_HEADER,
  CSRF_HEADER_VALUE,
  sessionResponseSchema,
  type SessionInfo,
} from '@routepilot/shared'
import { getJson, ApiClientError } from '../api/client'
import {
  afterUnauthenticated,
  authErrorMessage,
  firstStep,
  LOGIN_ATTEMPT_KEY,
  LOGIN_URL,
  STORYBLOK_APP_REDIRECT,
} from './boot'

export type SessionView =
  | { kind: 'loading' }
  | { kind: 'signed-in'; session: SessionInfo }
  | { kind: 'signed-out' }
  | { kind: 'error'; message: string }

const COOKIE_BLOCKED =
  'Your browser did not keep the sign-in cookie. Allow third-party cookies for this app, or use a Chromium-based browser.'

/**
 * The app shell's sign-in state (M6 logic, moved out of App.vue in M8 so the
 * dashboard can report an expired session through the same login-loop guard).
 */
export function useSession() {
  const view = ref<SessionView>({ kind: 'loading' })

  function startLogin(): void {
    sessionStorage.setItem(LOGIN_ATTEMPT_KEY, String(Date.now()))
    window.location.assign(LOGIN_URL)
  }

  /** A 401 from any endpoint: log in again, unless we just did (cookie blocked). */
  function handleUnauthenticated(): void {
    const lastAttempt = Number(sessionStorage.getItem(LOGIN_ATTEMPT_KEY)) || null
    if (afterUnauthenticated(lastAttempt, Date.now()).kind === 'start-login') return startLogin()
    view.value = { kind: 'error', message: COOKIE_BLOCKED }
  }

  async function checkSession(): Promise<void> {
    try {
      const body = await getJson('/api/session', sessionResponseSchema)
      sessionStorage.removeItem(LOGIN_ATTEMPT_KEY)
      view.value = { kind: 'signed-in', session: body.data }
    } catch (error) {
      if (error instanceof ApiClientError && error.code === 'UNAUTHENTICATED') {
        return handleUnauthenticated()
      }
      view.value = { kind: 'error', message: 'The API is unreachable. Please try again.' }
    }
  }

  async function logout(): Promise<void> {
    const response = await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { [CSRF_HEADER]: CSRF_HEADER_VALUE },
    }).catch(() => null)
    // 401: the session was already gone, which is the goal of a logout.
    if (response && (response.ok || response.status === 401)) {
      view.value = { kind: 'signed-out' }
      return
    }
    view.value = { kind: 'error', message: 'Sign-out failed. Please try again.' }
  }

  async function boot(): Promise<void> {
    const step = firstStep({
      isTopLevel: window.top === window.self,
      isDev: import.meta.env.DEV,
      search: window.location.search,
    })
    if (step.kind === 'redirect-to-storyblok') return window.location.assign(STORYBLOK_APP_REDIRECT)
    if (step.kind === 'auth-error') {
      view.value = { kind: 'error', message: authErrorMessage(step.reason) }
      return
    }
    await checkSession()
  }

  return { view, boot, startLogin, logout, handleUnauthenticated }
}
