import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { SessionInfo } from '@routepilot/shared'
import { AppError } from '../errors/app-error.js'

declare module 'fastify' {
  interface FastifyRequest {
    /**
     * The signed-in user and space, or null. Set by the session plugin from the
     * session cookie. Handlers read only this: tokens stay inside the session
     * store and are handed out by AuthService.getAccessContext (M7).
     */
    auth: SessionInfo | null
    /** The session id from the cookie, set only when it maps to a live session. */
    sessionId: string | null
  }
}

export function registerAuth(app: FastifyInstance): void {
  app.decorateRequest('auth', null)
  app.decorateRequest('sessionId', null)
}

/** preHandler for every route that needs a signed-in user. */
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
