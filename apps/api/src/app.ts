import { randomUUID } from 'node:crypto'
import Fastify, { type FastifyInstance } from 'fastify'
import type { Env } from './config/env.js'
import { redactUrl } from './lib/redact-url.js'
import { healthRoutes } from './modules/health/health.routes.js'
import { sessionRoutes } from './modules/session/session.routes.js'
import { registerAuth } from './plugins/auth.js'
import { registerErrorHandling } from './plugins/error-handler.js'
import { registerRateLimit } from './plugins/rate-limit.js'
import { registerSecurityHeaders } from './plugins/security-headers.js'

export interface BuildOptions {
  /** Where log lines go; tests pass a stream to assert what is (not) logged. */
  logStream?: { write(line: string): void }
}

/**
 * Builds the Fastify instance without starting it.
 * Tests call buildApp() and use app.inject(); the server entry calls listen().
 *
 * Order matters: error handling, headers and the auth decorator are set on the
 * root instance first, so every route registered afterwards inherits them.
 */
export async function buildApp(env: Env, options: BuildOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      // Secrets must never reach the logs: credentials in headers are redacted
      // by path, credentials in query strings by the request serializer.
      redact: {
        paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
        censor: '[REDACTED]',
      },
      serializers: {
        req: (request) => ({
          method: request.method,
          url: redactUrl(request.url),
          remoteAddress: request.ip,
        }),
      },
      ...(options.logStream ? { stream: options.logStream } : {}),
      ...(env.NODE_ENV === 'development' && !options.logStream
        ? { transport: { target: 'pino-pretty' } }
        : {}),
    },
    // Ids are generated here; an incoming X-Request-Id is not trusted.
    genReqId: () => randomUUID(),
    requestIdHeader: false,
    trustProxy: env.TRUST_PROXY,
  })

  registerErrorHandling(app)
  registerSecurityHeaders(app)
  registerAuth(app)
  await registerRateLimit(app, env.RATE_LIMIT_PER_MINUTE)

  await app.register(healthRoutes(env.APP_VERSION))
  await app.register(sessionRoutes)

  return app
}
