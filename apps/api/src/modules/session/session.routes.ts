import type { FastifyInstance } from 'fastify'
import type { ApiSuccess, SessionInfo } from '@routepilot/shared'
import { authOf, requireAuth } from '../../plugins/auth.js'

/**
 * GET /api/session: the Space App's first call. 200 with user, space and
 * roles when signed in; 401 UNAUTHENTICATED tells it to navigate to
 * /api/auth/start. Never returns tokens.
 */
export async function sessionRoutes(app: FastifyInstance) {
  app.get(
    '/api/session',
    { preHandler: requireAuth },
    async (request): Promise<ApiSuccess<SessionInfo>> => ({ data: authOf(request) }),
  )
}
