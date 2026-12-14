import { z } from 'zod'

/**
 * All configuration comes from environment variables and is validated once at boot.
 * A missing or malformed value stops the process with a readable error instead of
 * failing later on the first request that needs it.
 *
 * OAuth and Management API variables are added in M6/M7.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  APP_VERSION: z.string().default('0.0.0'),
  // true behind a proxy that sets X-Forwarded-For (Vercel). Without it, every
  // request would appear to come from the proxy and share one rate limit.
  TRUST_PROXY: z.stringbool().default(false),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(120),
})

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
