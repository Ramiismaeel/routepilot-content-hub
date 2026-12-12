import { randomUUID } from 'node:crypto'
import Fastify, { type FastifyInstance } from 'fastify'
import type { Env } from './config/env.js'
import { registerErrorHandling } from './plugins/error-handler.js'
import { healthRoutes } from './modules/health/health.routes.js'

/**
 * Builds the Fastify instance without starting it.
 * Tests call buildApp() and use app.inject(); the server entry calls listen().
 */
export async function buildApp(env: Env): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      // Secrets must never reach the logs. More paths are added with OAuth (M6).
      redact: {
        paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
        censor: '[REDACTED]',
      },
      ...(env.NODE_ENV === 'development' ? { transport: { target: 'pino-pretty' } } : {}),
    },
    genReqId: () => randomUUID(),
    requestIdHeader: false,
  })

  registerErrorHandling(app)
  await app.register(healthRoutes(env.APP_VERSION))

  return app
}
