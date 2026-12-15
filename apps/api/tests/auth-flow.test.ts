/**
 * The OAuth flow end to end: Fastify (via inject) against the LOCAL STAND-IN
 * authorization server (dev/oauth-stand-in.ts, real HTTP on 127.0.0.1).
 * The stand-in enforces client secret, redirect_uri, PKCE S256 and single-use
 * codes, so a broken verifier or state handling fails these tests.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance, LightMyRequestResponse } from 'fastify'
import { apiErrorSchema, CSRF_HEADER, sessionResponseSchema } from '@routepilot/shared'
import { startOAuthStandIn, type StandIn } from '../dev/oauth-stand-in.js'
import { buildApp } from '../src/app.js'
import { must, TEST_OAUTH, testEnv } from './support/env.js'

const SPACE = { id: 297199924606612, name: 'RoutePilot' }
const REDIRECT_URI = `${TEST_OAUTH.APP_BASE_URL}/api/auth/callback`

let standIn: StandIn
let app: FastifyInstance
let clock = Date.now()

async function startApp(overrides: Record<string, string> = {}) {
  app = await buildApp(testEnv({ STORYBLOK_OAUTH_ORIGIN_OVERRIDE: standIn.origin, ...overrides }), {
    now: () => clock,
  })
  return app
}

beforeEach(async () => {
  clock = Date.now()
  standIn = await startOAuthStandIn({
    clientId: TEST_OAUTH.STORYBLOK_CLIENT_ID,
    clientSecret: TEST_OAUTH.STORYBLOK_CLIENT_SECRET,
    redirectUri: REDIRECT_URI,
    space: SPACE,
    user: { id: 7, friendly_name: 'Rami' },
    autoApprove: true,
  })
})

afterEach(async () => {
  await app?.close()
  await standIn.close()
})

function cookie(res: LightMyRequestResponse, name: string) {
  return res.cookies.find((c) => c.name === name)
}

/** GET /api/auth/start, then let the stand-in "approve" and return the callback path. */
async function beginLogin() {
  const start = await app.inject({ method: 'GET', url: '/api/auth/start' })
  const tx = must(cookie(start, 'rp_tx'), 'transaction cookie').value
  const authorize = await fetch(start.headers.location as string, { redirect: 'manual' })
  const callback = new URL(must(authorize.headers.get('location'), 'redirect to callback'))
  return { start, tx, callbackPath: callback.pathname + callback.search, callback }
}

async function login() {
  const { tx, callbackPath } = await beginLogin()
  const res = await app.inject({ method: 'GET', url: callbackPath, cookies: { rp_tx: tx } })
  return { res, sid: cookie(res, 'rp_sid')?.value }
}

/** A completed login; fails the test if no session cookie came back. */
async function signedIn(): Promise<string> {
  const { sid } = await login()
  expect(sid).toMatch(/^[\w-]{43}$/)
  return must(sid, 'session cookie')
}

describe('GET /api/auth/start', () => {
  it('redirects to the authorize endpoint with PKCE S256, state and read_content', async () => {
    await startApp()
    const { start } = await beginLogin()

    expect(start.statusCode).toBe(302)
    const url = new URL(start.headers.location as string)
    expect(url.origin + url.pathname).toBe(`${standIn.origin}/oauth/authorize`)
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: TEST_OAUTH.STORYBLOK_CLIENT_ID,
      response_type: 'code',
      redirect_uri: REDIRECT_URI,
      scope: 'read_content',
      code_challenge_method: 'S256',
    })
    expect(url.searchParams.get('state')).toMatch(/^[\w-]{43}$/)
    expect(url.searchParams.get('code_challenge')).toMatch(/^[\w-]{43}$/)
    // The secret and the verifier never travel through the browser.
    expect(start.headers.location).not.toContain(TEST_OAUTH.STORYBLOK_CLIENT_SECRET)
  })

  it('sets an HttpOnly transaction cookie that holds neither state nor verifier', async () => {
    await startApp()
    const { start, tx } = await beginLogin()
    const state = new URL(start.headers.location as string).searchParams.get('state')

    expect(cookie(start, 'rp_tx')).toMatchObject({ httpOnly: true, path: '/', maxAge: 600 })
    expect(tx).not.toBe(state)
  })
})

describe('GET /api/auth/callback', () => {
  it('exchanges the code, creates a session and redirects to the app', async () => {
    await startApp()
    const { res, sid } = await login()

    expect(res.statusCode).toBe(302)
    expect(res.headers.location).toBe(`${TEST_OAUTH.APP_BASE_URL}/`)
    expect(standIn.counts.tokenRequests).toBe(1)
    expect(cookie(res, 'rp_sid')).toMatchObject({ httpOnly: true, sameSite: 'Lax' })
    // The transaction cookie is cleared.
    expect(cookie(res, 'rp_tx')?.value).toBe('')

    const session = await app.inject({
      method: 'GET',
      url: '/api/session',
      cookies: { rp_sid: must(sid, 'session cookie') },
    })
    expect(session.statusCode).toBe(200)
    expect(sessionResponseSchema.parse(session.json()).data).toEqual({
      user: { id: 7, name: 'Rami' },
      space: SPACE,
      roles: ['admin'],
    })
    // No token ever reaches the browser.
    expect(session.body).not.toMatch(/token/i)
  })

  it('rejects a callback whose state differs, without exchanging the code', async () => {
    await startApp()
    const { tx, callback } = await beginLogin()
    callback.searchParams.set('state', 'attacker-state')

    const res = await app.inject({
      method: 'GET',
      url: callback.pathname + callback.search,
      cookies: { rp_tx: tx },
    })
    expect(res.headers.location).toBe(`${TEST_OAUTH.APP_BASE_URL}/?auth_error=invalid_state`)
    expect(cookie(res, 'rp_sid')).toBeUndefined()
    expect(standIn.counts.tokenRequests).toBe(0)
  })

  it('accepts a callback only once (the transaction is single use)', async () => {
    await startApp()
    const { tx, callbackPath } = await beginLogin()
    await app.inject({ method: 'GET', url: callbackPath, cookies: { rp_tx: tx } })

    const replay = await app.inject({ method: 'GET', url: callbackPath, cookies: { rp_tx: tx } })
    expect(replay.headers.location).toBe(`${TEST_OAUTH.APP_BASE_URL}/?auth_error=invalid_state`)
    expect(standIn.counts.tokenRequests).toBe(1)
  })

  it('expires a login transaction after 10 minutes', async () => {
    await startApp()
    const { tx, callbackPath } = await beginLogin()
    clock += 10 * 60 * 1000

    const res = await app.inject({ method: 'GET', url: callbackPath, cookies: { rp_tx: tx } })
    expect(res.headers.location).toContain('auth_error=invalid_state')
  })

  it('never exchanges a code it did not ask for (no transaction cookie)', async () => {
    await startApp()
    const { callbackPath } = await beginLogin()

    const res = await app.inject({ method: 'GET', url: callbackPath })
    expect(res.headers.location).toBe(`${TEST_OAUTH.APP_BASE_URL}/`)
    expect(cookie(res, 'rp_sid')).toBeUndefined()
    expect(standIn.counts.tokenRequests).toBe(0)
  })

  it('refuses a session when space_id was changed in the URL', async () => {
    await startApp()
    const { tx, callback } = await beginLogin()
    callback.searchParams.set('space_id', '123456') // another EU space

    const res = await app.inject({
      method: 'GET',
      url: callback.pathname + callback.search,
      cookies: { rp_tx: tx },
    })
    expect(res.headers.location).toContain('auth_error=space_mismatch')
    expect(cookie(res, 'rp_sid')).toBeUndefined()
  })

  it('reports a declined consent screen', async () => {
    await startApp()
    const { tx } = await beginLogin()
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/callback?error=access_denied&state=x',
      cookies: { rp_tx: tx },
    })
    expect(res.headers.location).toBe(`${TEST_OAUTH.APP_BASE_URL}/?auth_error=access_denied`)
  })

  it('rejects a malformed callback', async () => {
    await startApp()
    const { tx } = await beginLogin()
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/callback?code=c&state=s&space_id=12abc',
      cookies: { rp_tx: tx },
    })
    expect(res.headers.location).toContain('auth_error=invalid_callback')
  })

  it('reports a wrong client secret as token_rejected', async () => {
    await startApp({ STORYBLOK_CLIENT_SECRET: 'wrong-secret' })
    const { res } = await login()
    expect(res.headers.location).toContain('auth_error=token_rejected')
  })

  it('ends the previous session of this browser (session fixation)', async () => {
    await startApp()
    const firstSid = await signedIn()
    const { tx, callbackPath } = await beginLogin()
    await app.inject({
      method: 'GET',
      url: callbackPath,
      cookies: { rp_tx: tx, rp_sid: firstSid },
    })

    const old = await app.inject({
      method: 'GET',
      url: '/api/session',
      cookies: { rp_sid: firstSid },
    })
    expect(old.statusCode).toBe(401)
  })
})

describe('cookies on HTTPS (deployed, inside the Storyblok iframe)', () => {
  it('uses __Host- names with Secure, SameSite=None and Partitioned', async () => {
    await startApp({ APP_BASE_URL: 'https://editorial.example.test' })
    const start = await app.inject({ method: 'GET', url: '/api/auth/start' })
    const setCookie = String(start.headers['set-cookie'])

    expect(setCookie).toMatch(/^__Host-rp_tx=/)
    expect(setCookie).toContain('Secure')
    expect(setCookie).toContain('SameSite=None')
    expect(setCookie).toContain('Partitioned')
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).not.toContain('Domain=')
  })
})

describe('session lifetime', () => {
  it('ends the session after SESSION_TTL_SECONDS', async () => {
    await startApp({ SESSION_TTL_SECONDS: '3600' })
    const sid = await signedIn()
    clock += 3600 * 1000

    const res = await app.inject({ method: 'GET', url: '/api/session', cookies: { rp_sid: sid } })
    expect(res.statusCode).toBe(401)
  })

  it('treats an unknown session id as anonymous', async () => {
    await startApp()
    const res = await app.inject({
      method: 'GET',
      url: '/api/session',
      cookies: { rp_sid: 'forged' },
    })
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('UNAUTHENTICATED')
  })
})

describe('POST /api/auth/logout', () => {
  it('requires the CSRF header', async () => {
    await startApp()
    const sid = await signedIn()
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      cookies: { rp_sid: sid },
    })

    expect(res.statusCode).toBe(403)
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('FORBIDDEN')
    const still = await app.inject({ method: 'GET', url: '/api/session', cookies: { rp_sid: sid } })
    expect(still.statusCode).toBe(200)
  })

  it('deletes the session server-side and clears the cookie', async () => {
    await startApp()
    const sid = await signedIn()
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      cookies: { rp_sid: sid },
      headers: { [CSRF_HEADER]: '1' },
    })

    expect(res.statusCode).toBe(204)
    expect(cookie(res, 'rp_sid')?.value).toBe('')
    // Even a copy of the old cookie is useless now.
    const after = await app.inject({ method: 'GET', url: '/api/session', cookies: { rp_sid: sid } })
    expect(after.statusCode).toBe(401)
  })
})

describe('rate limiting per session', () => {
  it('gives each signed-in session its own budget', async () => {
    await startApp({ RATE_LIMIT_PER_MINUTE: '3' })
    // Uses the anonymous (IP) budget: start + callback, twice = 4 requests > 3,
    // so log in once, then compare.
    const sid = await signedIn()
    const asSession = () =>
      app.inject({ method: 'GET', url: '/api/session', cookies: { rp_sid: sid } })

    expect((await asSession()).statusCode).toBe(200)
    expect((await asSession()).statusCode).toBe(200)
    expect((await asSession()).statusCode).toBe(200)
    expect((await asSession()).statusCode).toBe(429)
    // The anonymous budget (start + callback used 2 of 3) is separate.
    expect((await app.inject({ method: 'GET', url: '/api/session' })).statusCode).toBe(401)
  })
})
