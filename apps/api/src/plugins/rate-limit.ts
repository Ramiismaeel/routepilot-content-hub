import rateLimit from '@fastify/rate-limit'
import type { FastifyInstance } from 'fastify'
import { fingerprint } from '../lib/crypto.js'

/**
 * Per-client request limit for every route except health checks.
 *
 * Key: the session for signed-in requests, the IP otherwise. Editors behind
 * one office NAT share an IP but not a session, so they do not throttle each
 * other. Only a session the session plugin has verified counts: a random
 * cookie value would otherwise give an attacker a fresh budget per request.
 * That is why the check runs at preValidation: after the onRequest session
 * hook, but before any route preHandler such as requireAuth, so anonymous
 * requests to protected routes are counted too.
 *
 * The counter store is in memory, so on serverless each instance counts
 * separately; a shared Redis store is the production upgrade (M9).
 *
 * The plugin throws `{ statusCode: 429, message }`, which the central error
 * handler turns into RATE_LIMITED in the normal error envelope.
 */
export async function registerRateLimit(app: FastifyInstance, maxPerMinute: number) {
  await app.register(rateLimit, {
    global: true,
    hook: 'preValidation',
    max: maxPerMinute,
    timeWindow: '1 minute',
    keyGenerator: (request) =>
      request.sessionId ? `session:${fingerprint(request.sessionId)}` : `ip:${request.ip}`,
  })
}
