import { z } from 'zod'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/** An absolute URL without path, query or hash, e.g. https://editorial.example.com */
const originUrl = z
  .url()
  .transform((value) => new URL(value))
  .refine((url) => url.pathname === '/' && !url.search && !url.hash, {
    message: 'must be an origin only (scheme, host, optional port), no path or query',
  })
  .transform((url) => url.origin)

/** redis:// or rediss:// (TLS). The URL carries the password: never log it. */
const redisUrl = z
  .url()
  .refine((value) => ['redis:', 'rediss:'].includes(new URL(value).protocol), {
    message: 'must start with redis:// or rediss://',
  })

/** 32 random bytes, base64-encoded. Generate with: openssl rand -base64 32 */
const encryptionKey = z
  .string()
  .transform((value) => Buffer.from(value, 'base64'))
  .refine((key) => key.length === 32, { message: 'must be 32 bytes, base64-encoded' })

/**
 * All configuration comes from environment variables and is validated once at boot.
 * A missing or malformed value stops the process with a readable error instead of
 * failing later on the first request that needs it.
 */
const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    HOST: z.string().default('0.0.0.0'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    APP_VERSION: z.string().default('0.0.0'),
    // true behind a proxy that sets X-Forwarded-For (Vercel). Without it, every
    // request would appear to come from the proxy and share one rate limit.
    TRUST_PROXY: z.stringbool().default(false),
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(120),

    // ----- OAuth (M6) -----
    // From the plugin's settings in Storyblok. The secret never leaves this process.
    STORYBLOK_CLIENT_ID: z.string().min(1),
    STORYBLOK_CLIENT_SECRET: z.string().min(1),
    // Where the Space App and this API are served (one origin, see architecture section 5).
    APP_BASE_URL: originUrl,
    // Must match the callback URL in the plugin settings character for character.
    // Defaults to `${APP_BASE_URL}/api/auth/callback`.
    OAUTH_REDIRECT_URI: z.url().optional(),
    // AES-256-GCM key for session records at rest.
    SESSION_ENCRYPTION_KEY: encryptionKey,
    // Absolute session lifetime. Re-login is silent while the editor is signed in
    // to Storyblok, so a working day is enough.
    SESSION_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(300)
      .default(8 * 60 * 60),
    // LOCAL STAND-IN ONLY: replaces https://app.storyblok.com and the regional
    // OAuth hosts with a fake authorization server (apps/api/dev/oauth-stand-in.ts).
    // Refused in production.
    STORYBLOK_OAUTH_ORIGIN_OVERRIDE: originUrl.optional(),

    // ----- Management API (M7) -----
    // Requests per second per space. Storyblok allows 3 on Starter, 6 on paid plans.
    MAPI_REQUESTS_PER_SECOND: z.coerce.number().int().min(1).max(6).default(3),
    // Cost guard: stories audited per GET /api/content-audit. A cold audit
    // needs one Management API request per story (300 stories = ~100 s at 3/s).
    AUDIT_MAX_STORIES: z.coerce.number().int().min(1).max(5000).default(300),
    // Per-session limit for GET /api/content-audit (the global limit still applies).
    AUDIT_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(20),
    // LOCAL DEVELOPMENT ONLY: Management API calls use this Personal Access
    // Token instead of the editor's OAuth token (login still required, through
    // the stand-in). Refused in production: a PAT acts with its owner's full
    // rights, not the editor's.
    STORYBLOK_PERSONAL_ACCESS_TOKEN: z.string().min(1).optional(),

    // ----- Session store (M9) -----
    // Sessions, OAuth transactions and refresh locks. Without it the API uses
    // an in-memory store, which is refused in production (see below).
    REDIS_URL: redisUrl.optional(),
    // Namespace for every key. Use a different prefix per environment when
    // preview and production share one Redis database.
    REDIS_KEY_PREFIX: z
      .string()
      .regex(/^[a-z0-9:_-]*$/i, 'letters, digits, ":", "_" and "-" only')
      .default('routepilot:'),
  })
  .superRefine((env, ctx) => {
    const appUrl = new URL(env.APP_BASE_URL)
    const isLocal = LOCAL_HOSTS.has(appUrl.hostname)
    // Plain http is only acceptable for a local development machine: the session
    // cookie is a bearer credential and must not travel unencrypted.
    if (appUrl.protocol !== 'https:' && (!isLocal || env.NODE_ENV === 'production')) {
      ctx.addIssue({
        code: 'custom',
        path: ['APP_BASE_URL'],
        message: 'must use https (http is only allowed for localhost outside production)',
      })
    }
    if (env.STORYBLOK_PERSONAL_ACCESS_TOKEN && env.NODE_ENV === 'production') {
      ctx.addIssue({
        code: 'custom',
        path: ['STORYBLOK_PERSONAL_ACCESS_TOKEN'],
        message: 'is a local development aid and must not be set in production',
      })
    }
    if (env.NODE_ENV === 'production') {
      // Serverless instances share no memory: an in-memory session store would
      // lose logins between the start and the callback, and on every cold start.
      if (!env.REDIS_URL) {
        ctx.addIssue({
          code: 'custom',
          path: ['REDIS_URL'],
          message: 'is required in production (the in-memory store is for local development)',
        })
      } else if (new URL(env.REDIS_URL).protocol !== 'rediss:') {
        // Session records are encrypted, but the Redis password is not.
        ctx.addIssue({
          code: 'custom',
          path: ['REDIS_URL'],
          message: 'must use rediss:// (TLS) in production',
        })
      }
    }
    if (env.STORYBLOK_OAUTH_ORIGIN_OVERRIDE && env.NODE_ENV === 'production') {
      ctx.addIssue({
        code: 'custom',
        path: ['STORYBLOK_OAUTH_ORIGIN_OVERRIDE'],
        message: 'is a local testing aid and must not be set in production',
      })
    }
  })
  .transform((env) => ({
    ...env,
    OAUTH_REDIRECT_URI: env.OAUTH_REDIRECT_URI ?? `${env.APP_BASE_URL}/api/auth/callback`,
  }))

export type Env = z.infer<typeof envSchema>

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source)
  if (!result.success) {
    // Only variable names and issues are printed, never the values.
    const issues = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`)
    throw new Error(`Invalid environment configuration:\n${issues.join('\n')}`)
  }
  return result.data
}
