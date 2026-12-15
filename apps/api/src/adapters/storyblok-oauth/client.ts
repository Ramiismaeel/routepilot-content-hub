import { z } from 'zod'
import type { OAuthEndpoints, Region } from './endpoints.js'

/**
 * Response shapes, validated at runtime: an unexpected shape is treated as an
 * upstream failure instead of flowing into the session as `undefined`.
 * Shapes from the Storyblok OAuth docs and @storyblok/app-extension-auth 2.2.4
 * (isTokenSet, isUserInfo).
 */
const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  token_type: z.string().optional(),
})

// RFC 6749 section 6: the server MAY issue a new refresh token on refresh.
// If it does, the old one must be replaced; if not, the old one stays valid.
const refreshResponseSchema = tokenResponseSchema.extend({
  refresh_token: z.string().min(1).optional(),
})

const userInfoSchema = z.object({
  user: z.object({ id: z.number().int().positive(), friendly_name: z.string() }),
  space: z.object({ id: z.number().int().positive(), name: z.string() }),
  // Built-in roles have `name`; custom roles have `role` (official package: isRole).
  roles: z.array(z.union([z.object({ name: z.string() }), z.object({ role: z.string() })])),
})

const oauthErrorBodySchema = z.object({ error: z.string() })

export interface TokenSet {
  accessToken: string
  refreshToken: string
  /** Absolute time (ms since epoch) at which the access token expires. */
  expiresAt: number
}

export interface UserInfo {
  user: { id: number; name: string }
  space: { id: number; name: string }
  roles: string[]
}

/**
 * - `rejected`: Storyblok answered with an OAuth error (invalid_grant, ...).
 *   The code or refresh token is dead; retrying will not help.
 * - `unavailable`: network error, timeout, 5xx or 429. Retrying later may help.
 * - `invalid_response`: a 2xx whose body does not have the expected shape.
 */
export type OAuthFailure = 'rejected' | 'unavailable' | 'invalid_response'

export class StoryblokOAuthError extends Error {
  readonly failure: OAuthFailure
  readonly status: number | undefined
  /** The OAuth `error` code from the body (e.g. "invalid_grant"). Safe to log. */
  readonly oauthError: string | undefined

  constructor(failure: OAuthFailure, message: string, status?: number, oauthError?: string) {
    super(message)
    this.name = 'StoryblokOAuthError'
    this.failure = failure
    this.status = status
    this.oauthError = oauthError
  }
}

export interface StoryblokOAuthClientOptions {
  clientId: string
  clientSecret: string
  redirectUri: string
  endpoints: OAuthEndpoints
  /** Injected so tests can stub Storyblok without a network. */
  fetch?: typeof fetch
  now?: () => number
  timeoutMs?: number
}

/**
 * The three HTTP calls of the Storyblok OAuth flow. Knows nothing about
 * sessions, cookies or Fastify: it turns HTTP into typed results or a
 * StoryblokOAuthError.
 */
export class StoryblokOAuthClient {
  readonly #options: StoryblokOAuthClientOptions
  readonly #fetch: typeof fetch
  readonly #now: () => number

  constructor(options: StoryblokOAuthClientOptions) {
    this.#options = options
    this.#fetch = options.fetch ?? fetch
    this.#now = options.now ?? Date.now
  }

  /** Token exchange: authorization code + PKCE verifier -> tokens. */
  async exchangeCode(region: Region, code: string, codeVerifier: string): Promise<TokenSet> {
    const body = await this.#postToken(region, {
      grant_type: 'authorization_code',
      code,
      code_verifier: codeVerifier,
      redirect_uri: this.#options.redirectUri,
    })
    const tokens = parse(tokenResponseSchema, body, 'token response')
    return this.#toTokenSet(tokens.access_token, tokens.refresh_token, tokens.expires_in)
  }

  /** Refresh: a new access token (and possibly a new refresh token). */
  async refresh(region: Region, refreshToken: string): Promise<TokenSet> {
    const body = await this.#postToken(region, {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    })
    const tokens = parse(refreshResponseSchema, body, 'refresh response')
    return this.#toTokenSet(
      tokens.access_token,
      tokens.refresh_token ?? refreshToken,
      tokens.expires_in,
    )
  }

  /** Who the token belongs to: user, space and roles. */
  async userInfo(region: Region, accessToken: string): Promise<UserInfo> {
    const response = await this.#request(this.#options.endpoints.userInfoUrl(region), {
      headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
    })
    const info = parse(userInfoSchema, await readJson(response), 'user_info response')
    return {
      user: { id: info.user.id, name: info.user.friendly_name },
      space: info.space,
      roles: info.roles.map((role) => ('name' in role ? role.name : role.role)),
    }
  }

  /**
   * Token endpoint call. Client authentication with client_id and
   * client_secret in the form body ("client_secret_post", RFC 6749 section
   * 2.3.1), as the official package does. The body is form-encoded, as the
   * RFC requires for token requests.
   */
  async #postToken(region: Region, params: Record<string, string>): Promise<unknown> {
    const response = await this.#request(this.#options.endpoints.tokenUrl(region), {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
      },
      body: new URLSearchParams({
        ...params,
        client_id: this.#options.clientId,
        client_secret: this.#options.clientSecret,
      }),
    })
    return readJson(response)
  }

  async #request(url: string, init: RequestInit): Promise<Response> {
    let response: Response
    try {
      response = await this.#fetch(url, {
        ...init,
        redirect: 'error',
        signal: AbortSignal.timeout(this.#options.timeoutMs ?? 10_000),
      })
    } catch {
      // Network error or timeout. The original error is dropped on purpose:
      // some fetch errors include the request, and the request has secrets.
      throw new StoryblokOAuthError('unavailable', 'Storyblok OAuth is unreachable')
    }

    if (response.ok) return response

    const oauthError = await response
      .json()
      .then((body: unknown) => oauthErrorBodySchema.safeParse(body).data?.error)
      .catch(() => undefined)
    // 400/401 from a token endpoint are definitive answers (RFC 6749 section 5.2).
    const failure: OAuthFailure =
      response.status === 400 || response.status === 401 ? 'rejected' : 'unavailable'
    throw new StoryblokOAuthError(
      failure,
      `Storyblok OAuth answered ${response.status}`,
      response.status,
      oauthError,
    )
  }

  #toTokenSet(accessToken: string, refreshToken: string, expiresIn: number): TokenSet {
    return { accessToken, refreshToken, expiresAt: this.#now() + expiresIn * 1000 }
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    throw new StoryblokOAuthError('invalid_response', 'Storyblok OAuth answered with non-JSON')
  }
}

function parse<T extends z.ZodType>(schema: T, body: unknown, what: string): z.infer<T> {
  const result = schema.safeParse(body)
  if (!result.success) {
    // Paths only: the body itself may contain tokens.
    const paths = result.error.issues.map((issue) => issue.path.join('.')).join(', ')
    throw new StoryblokOAuthError('invalid_response', `Unexpected ${what} (${paths})`)
  }
  return result.data
}
