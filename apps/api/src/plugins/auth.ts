import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { SessionInfo } from '@routepilot/shared'
import { AppError } from '../errors/app-error.js'

declare module 'fastify' {
  interface FastifyRequest {
    /**
     * The signed-in user and space, or null. Set by the session plugin from the
     * session cookie (M6). Handlers read only this: tokens stay inside the
     * session store and the Management API client, never on the request.
     */
    auth: SessionInfo | null
  }
}

export function registerAuth(app: FastifyInstance): void {
  app.decorateRequest('auth', null)
}

/**
 * preHandler for every route that needs a signed-in user.
 * Until M6 nothing sets `request.auth`, so protected routes answer 401: the
 * honest state of an app without login, instead of a fake user.
 */
export async function requireAuth(request: FastifyRequest): Promise<void> {
  if (!request.auth) {
    throw new AppError('UNAUTHENTICATED', 'Sign in through Storyblok to use this app')
  }
}

/** The auth context inside a handler that runs after requireAuth. */
export function authOf(request: FastifyRequest): SessionInfo {
  if (!request.auth)
    throw new AppError('UNAUTHENTICATED', 'Sign in through Storyblok to use this app')
  return request.auth
}
