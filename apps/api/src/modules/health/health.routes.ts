import type { FastifyInstance } from 'fastify'
import type { ApiSuccess, Health } from '@routepilot/shared'

/** Liveness only: does not call Storyblok or Redis. */
export function healthRoutes(version: string) {
  return async (app: FastifyInstance) => {
    app.get(
      '/api/health',
      // Excluded from rate limiting: uptime monitors poll it.
      { config: { rateLimit: false } },
      async (): Promise<ApiSuccess<Health>> => ({
        data: { status: 'ok', version },
      }),
    )
  }
}
