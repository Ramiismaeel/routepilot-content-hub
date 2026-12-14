import rateLimit from '@fastify/rate-limit'
import type { FastifyInstance } from 'fastify'

/**
 * Per-client request limit for every route except health checks.
 *
 * The key is the client IP for now (correct only with TRUST_PROXY behind
 * Vercel). M6 switches signed-in requests to a per-session key. The counter
 * store is in memory, so on serverless each instance counts separately; a
 * shared Redis store is the production upgrade.
 *
 * The plugin throws `{ statusCode: 429, message }`, which the central error
 * handler turns into RATE_LIMITED in the normal error envelope.
 */
export async function registerRateLimit(app: FastifyInstance, maxPerMinute: number) {
  await app.register(rateLimit, {
    global: true,
    max: maxPerMinute,
    timeWindow: '1 minute',
  })
}
