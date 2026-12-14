import type { FastifyInstance } from 'fastify'

/**
 * Headers for every API response. The API only returns JSON and redirects,
 * so the list is short (no CSP or frame rules: those belong to the Space App's
 * HTML and are set where it is served, M8/M9).
 */
export function registerSecurityHeaders(app: FastifyInstance): void {
  app.addHook('onSend', async (request, reply) => {
    // Correlates a client-side error with the log line (same id as in the error envelope).
    reply.header('x-request-id', request.id)
    // JSON must never be interpreted as HTML or script.
    reply.header('x-content-type-options', 'nosniff')
    // Responses are per user and may contain content: no shared or browser caching.
    if (!reply.hasHeader('cache-control')) reply.header('cache-control', 'no-store')
    // URLs such as the OAuth callback carry codes; never send them to another site.
    reply.header('referrer-policy', 'no-referrer')
  })
}
