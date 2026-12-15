import type { FastifyInstance } from 'fastify'

/** Two years, the value hstspreload.org asks for. */
const HSTS = 'max-age=63072000; includeSubDomains'

/**
 * Headers for every response. API responses are JSON and redirects, so the
 * list is short; the Space App document adds its CSP and frame rules in
 * modules/space-app.
 *
 * HSTS only when the app is served over https (every deployment): browsers
 * then refuse plain http for this host, so the session cookie can never be
 * sent unencrypted, even if someone types http://.
 */
export function registerSecurityHeaders(app: FastifyInstance, options: { https: boolean }): void {
  app.addHook('onSend', async (request, reply) => {
    if (options.https) reply.header('strict-transport-security', HSTS)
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
