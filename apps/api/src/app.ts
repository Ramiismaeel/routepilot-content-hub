import { randomUUID } from 'node:crypto'
import cookie from '@fastify/cookie'
import Fastify, { type FastifyInstance } from 'fastify'
import { routePilotAuditOptions } from '@routepilot/content-quality'
import { createManagementApiFactory } from './adapters/storyblok-mapi/client.js'
import { StoryblokOAuthClient } from './adapters/storyblok-oauth/client.js'
import { oauthEndpoints } from './adapters/storyblok-oauth/endpoints.js'
import type { Env } from './config/env.js'
import { Cipher } from './lib/crypto.js'
import { redactUrl } from './lib/redact-url.js'
import { authRoutes } from './modules/auth/auth.routes.js'
import { AuthService } from './modules/auth/auth.service.js'
import { ManagementApiAccess } from './modules/auth/management-api-access.js'
import { AuditCache } from './modules/content-audit/audit-cache.js'
import { contentAuditRoutes } from './modules/content-audit/content-audit.routes.js'
import { ContentAuditService } from './modules/content-audit/content-audit.service.js'
import { healthRoutes } from './modules/health/health.routes.js'
import { sessionRoutes } from './modules/session/session.routes.js'
import { storiesRoutes } from './modules/stories/stories.routes.js'
import { registerAuth } from './plugins/auth.js'
import { registerErrorHandling } from './plugins/error-handler.js'
import { registerRateLimit } from './plugins/rate-limit.js'
import { registerSecurityHeaders } from './plugins/security-headers.js'
import { registerSession } from './plugins/session.js'
import { cookieConfig } from './session/cookies.js'
import { MemoryStore, type KeyValueStore } from './session/store.js'

export interface BuildOptions {
  /** Where log lines go; tests pass a stream to assert what is (not) logged. */
  logStream?: { write(line: string): void }
  /** Session/transaction storage. Defaults to in-memory (Redis in M9). */
  store?: KeyValueStore
  /** HTTP client for Storyblok; tests inject a stub. */
  fetch?: typeof fetch
  /** Clock; tests move time forward to expire tokens and sessions. */
  now?: () => number
  /** TESTS ONLY: base URL of a local Management API stub instead of Storyblok. */
  managementApiBaseUrl?: string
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

  // Composition root: the only place that knows which implementations are used.
  const now = options.now ?? Date.now
  const endpoints = oauthEndpoints(env.STORYBLOK_OAUTH_ORIGIN_OVERRIDE)
  const cookies = cookieConfig(env.APP_BASE_URL)
  const auth = new AuthService({
    store: options.store ?? new MemoryStore(now),
    cipher: new Cipher(env.SESSION_ENCRYPTION_KEY),
    oauth: new StoryblokOAuthClient({
      clientId: env.STORYBLOK_CLIENT_ID,
      clientSecret: env.STORYBLOK_CLIENT_SECRET,
      redirectUri: env.OAUTH_REDIRECT_URI,
      endpoints,
      now,
      ...(options.fetch ? { fetch: options.fetch } : {}),
    }),
    endpoints,
    clientId: env.STORYBLOK_CLIENT_ID,
    redirectUri: env.OAUTH_REDIRECT_URI,
    sessionTtlSeconds: env.SESSION_TTL_SECONDS,
    now,
  })

  const access = new ManagementApiAccess(auth, env.STORYBLOK_PERSONAL_ACCESS_TOKEN)
  const managementApi = createManagementApiFactory({
    requestsPerSecond: env.MAPI_REQUESTS_PER_SECOND,
    ...(options.managementApiBaseUrl ? { baseUrl: options.managementApiBaseUrl } : {}),
  })
  const audit = new ContentAuditService({
    auditOptions: routePilotAuditOptions,
    cache: new AuditCache(),
    maxStories: env.AUDIT_MAX_STORIES,
    concurrency: env.MAPI_REQUESTS_PER_SECOND,
  })
  if (access.mode === 'personal-access-token') {
    app.log.warn(
      'DEV MODE: Management API calls use STORYBLOK_PERSONAL_ACCESS_TOKEN, not the editor token',
    )
  }

  registerErrorHandling(app)
  registerSecurityHeaders(app)
  registerAuth(app)
  // Cookies are parsed, not signed: the session id is a random 256-bit value
  // that is looked up server-side, so a signature would add nothing.
  await app.register(cookie)
  registerSession(app, auth, cookies)
  await registerRateLimit(app, env.RATE_LIMIT_PER_MINUTE)

  await app.register(healthRoutes(env.APP_VERSION))
  await app.register(sessionRoutes)
  await app.register(storiesRoutes({ access, managementApi }))
  await app.register(
    contentAuditRoutes({
      access,
      managementApi,
      audit,
      auditRequestsPerMinute: env.AUDIT_RATE_LIMIT_PER_MINUTE,
    }),
  )
  await app.register(
    authRoutes({
      auth,
      cookies,
      appBaseUrl: env.APP_BASE_URL,
      sessionTtlSeconds: env.SESSION_TTL_SECONDS,
    }),
  )

  return app
}
