import type { FastifyInstance, FastifyReply } from 'fastify'
import { z } from 'zod'
import type { AuthErrorReason } from '@routepilot/shared'
import { requireCsrfHeader } from '../../plugins/csrf.js'
import type { CookieConfig } from '../../session/cookies.js'
import { AuthFlowError, TRANSACTION_TTL_SECONDS, type AuthService } from './auth.service.js'

export interface AuthRoutesOptions {
  auth: AuthService
  cookies: CookieConfig
  appBaseUrl: string
  sessionTtlSeconds: number
}

/**
 * The callback query. Lengths are capped so an oversized value cannot reach
 * the store or the token request. space_id must be a plain positive integer.
 */
const callbackQuerySchema = z.object({
  code: z.string().min(1).max(2048),
  state: z.string().min(1).max(256),
  space_id: z
    .string()
    .regex(/^[1-9]\d{0,15}$/)
    .transform(Number),
})

const callbackErrorSchema = z.object({ error: z.string().max(100) })

export function authRoutes({ auth, cookies, appBaseUrl, sessionTtlSeconds }: AuthRoutesOptions) {
  const appHome = `${appBaseUrl}/`
  const appHomeWithError = (reason: AuthErrorReason) =>
    `${appBaseUrl}/?auth_error=${encodeURIComponent(reason)}`

  return async (app: FastifyInstance) => {
    /**
     * GET /api/auth/start
     * Begins a login: creates state + PKCE, stores them, sets the transaction
     * cookie and redirects the browser to Storyblok's authorize endpoint.
     */
    app.get('/api/auth/start', async (_request, reply) => {
      const { transactionId, authorizeUrl } = await auth.startLogin()
      reply.setCookie(cookies.transactionName, transactionId, {
        ...cookies.options,
        maxAge: TRANSACTION_TTL_SECONDS,
      })
      return reply.redirect(authorizeUrl, 302)
    })

    /**
     * GET /api/auth/callback?code&state&space_id   (or ?error=access_denied)
     * Storyblok sends the browser here after consent. This is a navigation,
     * not a fetch, so the answer is always a redirect back to the Space App:
     * to "/" on success, to "/?auth_error=<reason>" on failure.
     */
    app.get('/api/auth/callback', async (request, reply) => {
      const transactionId = request.cookies[cookies.transactionName]
      // The transaction cookie is single use, whatever the outcome.
      reply.clearCookie(cookies.transactionName, cookies.options)

      const denied = callbackErrorSchema.safeParse(request.query)
      if (denied.success) {
        request.log.warn({ oauthError: denied.data.error }, 'Storyblok returned an OAuth error')
        return fail(reply, denied.data.error === 'access_denied' ? 'access_denied' : 'login_failed')
      }

      // No transaction cookie: this callback was not started by /api/auth/start
      // in this browser (for example, Storyblok's redirect right after installing
      // the app). Never exchange a code we did not ask for; send the browser
      // home, where the Space App starts a proper login.
      if (!transactionId) {
        request.log.info('Callback without a login transaction, restarting from the app')
        return reply.redirect(appHome, 302)
      }

      const query = callbackQuerySchema.safeParse(request.query)
      if (!query.success) return fail(reply, 'invalid_callback')

      try {
        const { sessionId, info } = await auth.completeLogin({
          transactionId,
          code: query.data.code,
          state: query.data.state,
          spaceId: query.data.space_id,
        })

        // Session fixation defence: always a brand-new id, and any session the
        // browser had before is ended rather than reused.
        if (request.sessionId) await auth.logout(request.sessionId)
        reply.setCookie(cookies.sessionName, sessionId, {
          ...cookies.options,
          maxAge: sessionTtlSeconds,
        })
        request.log.info({ userId: info.user.id, spaceId: info.space.id }, 'Signed in')
        return reply.redirect(appHome, 302)
      } catch (error) {
        if (error instanceof AuthFlowError) {
          request.log.warn(
            { reason: error.reason, oauthError: error.oauthError, detail: error.message },
            'Login failed',
          )
          return fail(reply, error.reason)
        }
        request.log.error({ err: error }, 'Login failed unexpectedly')
        return fail(reply, 'login_failed')
      }
    })

    /**
     * POST /api/auth/logout
     * Ends the server-side session and expires the cookie. Idempotent: 204
     * whether or not a session existed. Needs the CSRF header because the
     * cookie is sent cross-site (SameSite=None).
     */
    app.post('/api/auth/logout', { preHandler: requireCsrfHeader }, async (request, reply) => {
      if (request.sessionId) await auth.logout(request.sessionId)
      reply.clearCookie(cookies.sessionName, cookies.options)
      return reply.status(204).send()
    })
  }

  function fail(reply: FastifyReply, reason: AuthErrorReason) {
    return reply.redirect(appHomeWithError(reason), 302)
  }
}
