import type { FastifyRequest } from 'fastify'
import type { MapiAccess } from '../../adapters/storyblok-mapi/client.js'
import { regionOfSpace } from '../../adapters/storyblok-oauth/endpoints.js'
import { AppError } from '../../errors/app-error.js'
import type { AuthService } from './auth.service.js'

/**
 * Decides which credential a Management API call uses for this request.
 *
 * Production: the signed-in editor's OAuth access token, refreshed by
 * AuthService when it is about to expire. The API acts with the editor's own
 * Storyblok permissions, never with a shared admin token.
 *
 * Local development (STORYBLOK_PERSONAL_ACCESS_TOKEN set, refused in
 * production by env.ts): a free Storyblok plan cannot register an OAuth app,
 * so the login runs against the local OAuth stand-in and the data comes from
 * the real space through a Personal Access Token. The session is still
 * required and still refreshed: only the credential sent to Storyblok changes.
 */
export class ManagementApiAccess {
  readonly #auth: AuthService
  readonly #personalAccessToken: string | undefined

  constructor(auth: AuthService, personalAccessToken?: string) {
    this.#auth = auth
    this.#personalAccessToken = personalAccessToken
  }

  get mode(): 'oauth' | 'personal-access-token' {
    return this.#personalAccessToken ? 'personal-access-token' : 'oauth'
  }

  async forRequest(request: FastifyRequest): Promise<MapiAccess> {
    if (!request.sessionId) {
      throw new AppError('UNAUTHENTICATED', 'Sign in through Storyblok to use this app')
    }
    // Validates the session and refreshes the token if needed (throws 401/502).
    const context = await this.#auth.getAccessContext(request.sessionId)

    if (!this.#personalAccessToken) {
      return {
        credential: { kind: 'oauth', token: context.accessToken },
        spaceId: context.spaceId,
        region: context.region,
      }
    }

    // The space always comes from the session, so a request can never pick
    // another space, in dev mode either.
    const region = regionOfSpace(context.spaceId)
    if (!region) throw new AppError('BAD_REQUEST', 'The session space has no supported region')
    return {
      credential: { kind: 'personal', token: this.#personalAccessToken },
      spaceId: context.spaceId,
      region,
    }
  }
}
