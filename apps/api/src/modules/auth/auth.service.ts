import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { AuthErrorReason, SessionInfo } from '@routepilot/shared'
import {
  StoryblokOAuthError,
  type StoryblokOAuthClient,
} from '../../adapters/storyblok-oauth/client.js'
import {
  regionOfSpace,
  type OAuthEndpoints,
  type Region,
} from '../../adapters/storyblok-oauth/endpoints.js'
import { AppError } from '../../errors/app-error.js'
import { createPkcePair, randomToken, safeEqual, type Cipher } from '../../lib/crypto.js'
import type { KeyValueStore } from '../../session/store.js'

/** How long a started login may take until the callback (consent screen included). */
export const TRANSACTION_TTL_SECONDS = 10 * 60
/** Refresh this long before the access token expires (same margin as the official package). */
export const REFRESH_MARGIN_MS = 60_000
/** Least privilege: the dashboard only reads. */
export const OAUTH_SCOPE = 'read_content'

const transactionSchema = z.object({
  state: z.string(),
  codeVerifier: z.string(),
})
type Transaction = z.infer<typeof transactionSchema>

const sessionRecordSchema = z.object({
  user: z.object({ id: z.number(), name: z.string() }),
  space: z.object({ id: z.number(), name: z.string() }),
  roles: z.array(z.string()),
  region: z.enum(['eu', 'us', 'ca', 'ap', 'cn']),
  accessToken: z.string(),
  refreshToken: z.string(),
  /** When the access token expires (ms). */
  accessTokenExpiresAt: z.number(),
  /** When the whole session ends (ms). Refreshing does not extend it. */
  sessionExpiresAt: z.number(),
})
type SessionRecord = z.infer<typeof sessionRecordSchema>

/** A login that cannot complete. The route turns it into a redirect with `?auth_error=`. */
export class AuthFlowError extends Error {
  readonly reason: AuthErrorReason
  readonly oauthError: string | undefined

  constructor(reason: AuthErrorReason, message: string, oauthError?: string) {
    super(message)
    this.name = 'AuthFlowError'
    this.reason = reason
    this.oauthError = oauthError
  }
}

export interface AuthServiceOptions {
  store: KeyValueStore
  cipher: Cipher
  oauth: StoryblokOAuthClient
  endpoints: OAuthEndpoints
  clientId: string
  redirectUri: string
  sessionTtlSeconds: number
  now?: () => number
}

export interface CallbackInput {
  transactionId: string
  code: string
  state: string
  spaceId: number
}

/** What the Management API client (M7) needs for one request. */
export interface AccessContext {
  accessToken: string
  region: Region
  spaceId: number
}

/**
 * The OAuth 2.0 Authorization Code flow with PKCE, and the server-side
 * session that follows it. Framework-free: routes handle cookies and
 * redirects, this class handles the protocol and the storage.
 *
 * Storage layout (values AES-256-GCM encrypted, keys hashed):
 *   oauth_tx:<sha256(txId)>  -> { state, codeVerifier }           10 min, single use
 *   session:<sha256(sid)>    -> { user, space, roles, region, tokens } until sessionExpiresAt
 */
export class AuthService {
  readonly #o: AuthServiceOptions
  readonly #now: () => number
  /** Refreshes in flight, per session: concurrent requests share one refresh. */
  readonly #refreshing = new Map<string, Promise<SessionRecord | null>>()

  constructor(options: AuthServiceOptions) {
    this.#o = options
    this.#now = options.now ?? Date.now
  }

  /**
   * Login start: create state and PKCE pair, remember them server-side, and build
   * the URL of Storyblok's consent screen. The caller stores `transactionId`
   * in a short-lived cookie: it is the only link between this browser and
   * the stored state and verifier.
   */
  async startLogin(): Promise<{ transactionId: string; authorizeUrl: string }> {
    const transactionId = randomToken()
    const state = randomToken()
    const pkce = createPkcePair()

    const transaction: Transaction = { state, codeVerifier: pkce.verifier }
    await this.#put(txKey(transactionId), transaction, TRANSACTION_TTL_SECONDS)

    const url = new URL(this.#o.endpoints.authorizeUrl)
    url.search = new URLSearchParams({
      client_id: this.#o.clientId,
      response_type: 'code',
      redirect_uri: this.#o.redirectUri,
      scope: OAUTH_SCOPE,
      state,
      code_challenge: pkce.challenge,
      code_challenge_method: 'S256',
    }).toString()

    return { transactionId, authorizeUrl: url.toString() }
  }

  /**
   * Callback: validate it, exchange the code, identify the user
   * and space, and create a session. Returns the new session id.
   */
  async completeLogin(input: CallbackInput): Promise<{ sessionId: string; info: SessionInfo }> {
    // Single use: the transaction is deleted whatever happens next, so a
    // replayed callback URL finds nothing.
    const transaction = await this.#take(txKey(input.transactionId), transactionSchema)
    if (!transaction) {
      throw new AuthFlowError('invalid_state', 'Login transaction missing or expired')
    }
    if (!safeEqual(input.state, transaction.state)) {
      throw new AuthFlowError('invalid_state', 'state does not match the login transaction')
    }

    const region = regionOfSpace(input.spaceId)
    if (!region) {
      throw new AuthFlowError('unsupported_region', 'space_id maps to no supported region')
    }

    const tokens = await this.#callStoryblok(() =>
      this.#o.oauth.exchangeCode(region, input.code, transaction.codeVerifier),
    )
    const userInfo = await this.#callStoryblok(() =>
      this.#o.oauth.userInfo(region, tokens.accessToken),
    )

    // space_id came through the browser (the callback URL) and could have been
    // edited. user_info comes from Storyblok over TLS with our token: trust that,
    // and refuse if the two disagree.
    if (userInfo.space.id !== input.spaceId) {
      throw new AuthFlowError('space_mismatch', 'Token belongs to another space than space_id')
    }

    const sessionId = randomToken()
    const now = this.#now()
    const record: SessionRecord = {
      user: userInfo.user,
      space: userInfo.space,
      roles: userInfo.roles,
      region,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessTokenExpiresAt: tokens.expiresAt,
      sessionExpiresAt: now + this.#o.sessionTtlSeconds * 1000,
    }
    await this.#saveSession(sessionId, record)
    return { sessionId, info: toInfo(record) }
  }

  /** The public part of a session, or null if it does not exist or has expired. */
  async getSession(sessionId: string): Promise<SessionInfo | null> {
    const record = await this.#loadSession(sessionId)
    return record ? toInfo(record) : null
  }

  /**
   * A valid access token for Management API calls (M7), refreshed first when
   * it expires within REFRESH_MARGIN_MS.
   *
   * Throws UNAUTHENTICATED when the session is gone or Storyblok rejects the
   * refresh token (the session is deleted), UPSTREAM_ERROR when Storyblok is
   * unavailable (the session is kept, the next request retries).
   */
  async getAccessContext(sessionId: string): Promise<AccessContext> {
    let record = await this.#loadSession(sessionId)
    if (record && record.accessTokenExpiresAt - this.#now() < REFRESH_MARGIN_MS) {
      record = await this.#refreshOnce(sessionId, record)
    }
    if (!record) {
      throw new AppError('UNAUTHENTICATED', 'Your Storyblok session has ended. Sign in again.')
    }
    return { accessToken: record.accessToken, region: record.region, spaceId: record.space.id }
  }

  async logout(sessionId: string): Promise<void> {
    // Storyblok documents no token revocation endpoint, so logging out ends
    // our session; the tokens are deleted with it and expire on their own.
    await this.#o.store.delete(sessionKey(sessionId))
  }

  /**
   * Two parallel requests may both see an expiring token. Without this, both
   * would refresh; if Storyblok rotates refresh tokens, the second refresh
   * would use an already-spent token and log the user out.
   *
   * The Map only coordinates requests inside one process. With several
   * serverless instances, a Redis lock (SET NX PX) is the production answer.
   */
  #refreshOnce(sessionId: string, record: SessionRecord): Promise<SessionRecord | null> {
    const key = sessionKey(sessionId)
    const pending = this.#refreshing.get(key)
    if (pending) return pending

    const refresh = this.#refresh(sessionId, record).finally(() => this.#refreshing.delete(key))
    this.#refreshing.set(key, refresh)
    return refresh
  }

  async #refresh(sessionId: string, record: SessionRecord): Promise<SessionRecord | null> {
    let tokens
    try {
      tokens = await this.#o.oauth.refresh(record.region, record.refreshToken)
    } catch (error) {
      if (error instanceof StoryblokOAuthError && error.failure === 'rejected') {
        // Refresh token revoked or expired (e.g. the app was uninstalled):
        // the session can never work again.
        await this.logout(sessionId)
        return null
      }
      throw new AppError('UPSTREAM_ERROR', 'Storyblok is not reachable right now')
    }

    const updated: SessionRecord = {
      ...record,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessTokenExpiresAt: tokens.expiresAt,
    }
    await this.#saveSession(sessionId, updated)
    return updated
  }

  async #callStoryblok<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call()
    } catch (error) {
      if (error instanceof StoryblokOAuthError) {
        throw new AuthFlowError(
          error.failure === 'rejected' ? 'token_rejected' : 'storyblok_unavailable',
          error.message,
          error.oauthError,
        )
      }
      throw error
    }
  }

  async #loadSession(sessionId: string): Promise<SessionRecord | null> {
    const record = await this.#get(sessionKey(sessionId), sessionRecordSchema)
    if (!record || record.sessionExpiresAt <= this.#now()) return null
    return record
  }

  async #saveSession(sessionId: string, record: SessionRecord): Promise<void> {
    const ttlSeconds = Math.ceil((record.sessionExpiresAt - this.#now()) / 1000)
    if (ttlSeconds <= 0) return
    await this.#put(sessionKey(sessionId), record, ttlSeconds)
  }

  async #put(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    await this.#o.store.set(key, this.#o.cipher.encrypt(JSON.stringify(value), key), ttlSeconds)
  }

  async #get<T extends z.ZodType>(key: string, schema: T): Promise<z.infer<T> | null> {
    return this.#decode(key, await this.#o.store.get(key), schema)
  }

  async #take<T extends z.ZodType>(key: string, schema: T): Promise<z.infer<T> | null> {
    return this.#decode(key, await this.#o.store.take(key), schema)
  }

  #decode<T extends z.ZodType>(key: string, stored: string | null, schema: T): z.infer<T> | null {
    if (stored === null) return null
    const json = this.#o.cipher.decrypt(stored, key)
    if (json === null) return null
    try {
      const result = schema.safeParse(JSON.parse(json))
      return result.success ? result.data : null
    } catch {
      return null
    }
  }
}

/**
 * Store keys contain a hash of the id, not the id itself: someone who can
 * list the store's keys (a leaked Redis dump, an admin console) still cannot
 * build a working session cookie from them.
 */
function sessionKey(sessionId: string): string {
  return `session:${sha256(sessionId)}`
}

function txKey(transactionId: string): string {
  return `oauth_tx:${sha256(transactionId)}`
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function toInfo(record: SessionRecord): SessionInfo {
  return { user: record.user, space: record.space, roles: record.roles }
}
