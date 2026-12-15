/** Token refresh, against the LOCAL STAND-IN authorization server (not Storyblok). */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { startOAuthStandIn, type StandIn } from '../dev/oauth-stand-in.js'
import { StoryblokOAuthClient } from '../src/adapters/storyblok-oauth/client.js'
import { oauthEndpoints } from '../src/adapters/storyblok-oauth/endpoints.js'
import { Cipher } from '../src/lib/crypto.js'
import {
  AuthService,
  REFRESH_MARGIN_MS,
  REFRESH_WAIT_ATTEMPTS,
} from '../src/modules/auth/auth.service.js'
import { MemoryStore, type KeyValueStore } from '../src/session/store.js'
import { must } from './support/env.js'

const CLIENT = { clientId: 'cid', clientSecret: 'secret' }
const REDIRECT_URI = 'http://localhost:5173/api/auth/callback'
const EXPIRES_IN = 899

let standIn: StandIn
let clock: number
let store: MemoryStore
let auth: AuthService

/** One AuthService = one API instance. Several sharing `store` = several serverless instances. */
function makeAuth(sharedStore: KeyValueStore, sleep?: (ms: number) => Promise<void>): AuthService {
  const endpoints = oauthEndpoints(standIn.origin)
  const now = () => clock
  return new AuthService({
    store: sharedStore,
    cipher: new Cipher(Buffer.alloc(32, 7)),
    oauth: new StoryblokOAuthClient({ ...CLIENT, redirectUri: REDIRECT_URI, endpoints, now }),
    endpoints,
    clientId: CLIENT.clientId,
    redirectUri: REDIRECT_URI,
    sessionTtlSeconds: 8 * 60 * 60,
    now,
    ...(sleep ? { sleep } : {}),
  })
}

beforeEach(async () => {
  clock = Date.now()
  standIn = await startOAuthStandIn({
    ...CLIENT,
    redirectUri: REDIRECT_URI,
    autoApprove: true,
    expiresIn: EXPIRES_IN,
    rotateRefreshTokens: true,
  })
  store = new MemoryStore(() => clock)
  auth = makeAuth(store)
})

afterEach(async () => {
  await standIn.close()
})

async function signIn(): Promise<string> {
  const { transactionId, authorizeUrl } = await auth.startLogin()
  const authorize = await fetch(authorizeUrl, { redirect: 'manual' })
  const callback = new URL(must(authorize.headers.get('location'), 'callback redirect'))
  const { sessionId } = await auth.completeLogin({
    transactionId,
    code: must(callback.searchParams.get('code'), 'code'),
    state: must(callback.searchParams.get('state'), 'state'),
    spaceId: Number(callback.searchParams.get('space_id')),
  })
  return sessionId
}

/** Moves the clock to just inside the refresh margin of the current token. */
function nearExpiry() {
  clock += EXPIRES_IN * 1000 - REFRESH_MARGIN_MS + 1
}

describe('AuthService.getAccessContext', () => {
  it('returns the stored token while it is fresh', async () => {
    const sid = await signIn()
    const context = await auth.getAccessContext(sid)

    expect(context).toMatchObject({ region: 'eu', spaceId: 123456 })
    expect(standIn.counts.refreshRequests).toBe(0)
  })

  it('refreshes once for parallel requests, and keeps the rotated refresh token', async () => {
    const sid = await signIn()
    const before = await auth.getAccessContext(sid)
    nearExpiry()

    const results = await Promise.all([1, 2, 3].map(() => auth.getAccessContext(sid)))
    expect(standIn.counts.refreshRequests).toBe(1)
    expect(new Set(results.map((r) => r.accessToken)).size).toBe(1)
    expect(results[0]?.accessToken).not.toBe(before.accessToken)

    // A second refresh only works if the rotated refresh token was stored.
    nearExpiry()
    await auth.getAccessContext(sid)
    expect(standIn.counts.refreshRequests).toBe(2)
  })

  it('ends the session when Storyblok rejects the refresh token', async () => {
    const sid = await signIn()
    standIn.revokeAllRefreshTokens()
    nearExpiry()

    await expect(auth.getAccessContext(sid)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' })
    expect(await auth.getSession(sid)).toBeNull()
  })

  it('keeps the session when Storyblok is unreachable, so a later request can retry', async () => {
    const sid = await signIn()
    await standIn.close()
    nearExpiry()

    await expect(auth.getAccessContext(sid)).rejects.toMatchObject({ code: 'UPSTREAM_ERROR' })
    expect(await auth.getSession(sid)).not.toBeNull()
  })

  it('does not extend the session lifetime when refreshing', async () => {
    const sid = await signIn()
    clock += 8 * 60 * 60 * 1000 // past sessionExpiresAt, also past the token expiry

    await expect(auth.getAccessContext(sid)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' })
    expect(standIn.counts.refreshRequests).toBe(0)
  })
})

describe('token refresh across instances (shared store)', () => {
  it('refreshes once when two instances see the expiring token at the same time', async () => {
    const sid = await signIn()
    const instanceB = makeAuth(store, () => new Promise((resolve) => setTimeout(resolve, 5)))
    nearExpiry()

    const [a, b] = await Promise.all([auth.getAccessContext(sid), instanceB.getAccessContext(sid)])

    // Refresh tokens rotate in the stand-in: a second refresh with the spent
    // token would have been rejected and would have ended the session.
    expect(standIn.counts.refreshRequests).toBe(1)
    expect(a.accessToken).toBe(b.accessToken)
    expect(await auth.getSession(sid)).not.toBeNull()
  })

  it('does not refresh again when another instance already did', async () => {
    const sid = await signIn()
    nearExpiry()
    await makeAuth(store).getAccessContext(sid)
    expect(standIn.counts.refreshRequests).toBe(1)

    // This instance read nothing stale: it loads the fresh record and uses it.
    await auth.getAccessContext(sid)
    expect(standIn.counts.refreshRequests).toBe(1)
  })

  it('waits for the lock holder, then answers 502 if no new token appears', async () => {
    // Simulates another instance that holds the lock and is still busy (or crashed).
    const lockKeys: string[] = []
    class LockedStore extends MemoryStore {
      locked = false
      override async setIfAbsent(key: string, value: string, ttl: number): Promise<boolean> {
        lockKeys.push(key)
        return this.locked ? false : super.setIfAbsent(key, value, ttl)
      }
    }
    const lockedStore = new LockedStore(() => clock)
    let waits = 0
    auth = makeAuth(lockedStore, async () => {
      waits++
    })
    const sid = await signIn()
    lockedStore.locked = true
    nearExpiry()

    await expect(auth.getAccessContext(sid)).rejects.toMatchObject({ code: 'UPSTREAM_ERROR' })
    expect(waits).toBe(REFRESH_WAIT_ATTEMPTS)
    expect(standIn.counts.refreshRequests).toBe(0)
    expect(lockKeys[0]).toMatch(/^refresh_lock:[0-9a-f]{64}$/)
    // Not a sign-out: the next request can retry once the lock has expired.
    expect(await auth.getSession(sid)).not.toBeNull()
  })
})

describe('session storage at rest', () => {
  it('stores neither tokens nor the session id in readable form', async () => {
    const writes: [string, string][] = []
    class SpyStore extends MemoryStore {
      override async set(key: string, value: string, ttl: number): Promise<void> {
        writes.push([key, value])
        return super.set(key, value, ttl)
      }
    }
    auth = makeAuth(new SpyStore(() => clock))
    const sid = await signIn()
    const { accessToken } = await auth.getAccessContext(sid)

    const dump = JSON.stringify(writes)
    expect(dump).not.toContain(sid)
    expect(dump).not.toContain(accessToken)
    expect(writes.map(([key]) => key.split(':')[0])).toEqual(['oauth_tx', 'session'])
  })
})
