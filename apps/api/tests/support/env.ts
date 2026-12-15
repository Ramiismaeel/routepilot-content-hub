import { loadEnv, type Env } from '../../src/config/env.js'

/** Fixed, obviously fake values. 32 zero bytes is a valid key shape, nothing more. */
export const TEST_OAUTH = {
  STORYBLOK_CLIENT_ID: 'test-client-id',
  STORYBLOK_CLIENT_SECRET: 'test-client-secret',
  APP_BASE_URL: 'http://localhost:5173',
  SESSION_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
}

/** A valid test configuration; override any variable per test. */
export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent', ...TEST_OAUTH, ...overrides })
}

/** Narrows away null/undefined, failing the test with a readable message. */
export function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Expected ${what}`)
  return value
}
