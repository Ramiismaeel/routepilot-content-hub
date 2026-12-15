import type { FastifyInstance } from 'fastify'
import type { ApiSuccess, Health, Readiness } from '@routepilot/shared'
import type { KeyValueStore } from '../../session/store.js'

interface HealthOptions {
  version: string
  store: KeyValueStore
}

export function healthRoutes({ version, store }: HealthOptions) {
  return async (app: FastifyInstance) => {
    /** Liveness: the process answers. Touches nothing else. */
    app.get(
      '/api/health',
      // Excluded from rate limiting: uptime monitors poll it.
      { config: { rateLimit: false } },
      async (): Promise<ApiSuccess<Health>> => ({
        data: { status: 'ok', version },
      }),
    )

    /**
     * Readiness: the session store answers. A failure surfaces as the
     * standard 503 SERVICE_UNAVAILABLE envelope through the error handler.
     * Rate limited like any route: each call is a paid Redis command.
     */
    app.get('/api/health/ready', async (): Promise<ApiSuccess<Readiness>> => {
      await store.ping()
      return { data: { status: 'ready', store: store.kind } }
    })
  }
}
