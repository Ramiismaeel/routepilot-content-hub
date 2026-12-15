import type { FastifyInstance } from 'fastify'
import type { AuthService } from '../modules/auth/auth.service.js'
import type { CookieConfig } from '../session/cookies.js'

/**
 * Resolves the session cookie on every request, before rate limiting and
 * route handlers run. Sets `request.auth` (user, space, roles) and
 * `request.sessionId` only when the id maps to a live session; an unknown or
 * expired id simply leaves the request anonymous.
 */
export function registerSession(app: FastifyInstance, auth: AuthService, cookies: CookieConfig) {
  app.addHook('onRequest', async (request) => {
    const sessionId = request.cookies[cookies.sessionName]
    if (!sessionId) return
    const info = await auth.getSession(sessionId)
    if (!info) return
    request.auth = info
    request.sessionId = sessionId
  })
}
