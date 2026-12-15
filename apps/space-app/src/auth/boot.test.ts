import { describe, expect, it } from 'vitest'
import { afterUnauthenticated, firstStep, LOGIN_LOOP_WINDOW_MS } from './boot'

describe('firstStep', () => {
  it('sends a top-level window back into the Storyblok iframe', () => {
    expect(firstStep({ isTopLevel: true, isDev: false, search: '' })).toEqual({
      kind: 'redirect-to-storyblok',
    })
  })

  it('stays top-level in local development', () => {
    expect(firstStep({ isTopLevel: true, isDev: true, search: '' }).kind).toBe('check-session')
  })

  it('shows a known auth error and maps unknown values to login_failed', () => {
    expect(
      firstStep({ isTopLevel: false, isDev: false, search: '?auth_error=access_denied' }),
    ).toEqual({
      kind: 'auth-error',
      reason: 'access_denied',
    })
    expect(
      firstStep({ isTopLevel: false, isDev: false, search: '?auth_error=<img onerror=x>' }),
    ).toEqual({ kind: 'auth-error', reason: 'login_failed' })
  })

  it('checks the session otherwise', () => {
    expect(firstStep({ isTopLevel: false, isDev: false, search: '?space_id=1' }).kind).toBe(
      'check-session',
    )
  })
})

describe('afterUnauthenticated', () => {
  it('starts a login the first time', () => {
    expect(afterUnauthenticated(null, 1000).kind).toBe('start-login')
  })

  it('stops instead of looping when a login just happened', () => {
    expect(afterUnauthenticated(1000, 1000 + LOGIN_LOOP_WINDOW_MS - 1).kind).toBe('cookie-blocked')
    expect(afterUnauthenticated(1000, 1000 + LOGIN_LOOP_WINDOW_MS).kind).toBe('start-login')
  })
})
