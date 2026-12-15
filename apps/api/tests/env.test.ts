import { describe, expect, it } from 'vitest'
import { loadEnv } from '../src/config/env.js'
import { TEST_OAUTH } from './support/env.js'

const valid = { NODE_ENV: 'development', ...TEST_OAUTH }
/** Fake host; the value is never connected to. */
const TLS_REDIS = 'rediss://default:fake-password@redis.example.com:6379'
const prod = {
  ...valid,
  NODE_ENV: 'production',
  APP_BASE_URL: 'https://editorial.example.com',
  REDIS_URL: TLS_REDIS,
}

describe('loadEnv', () => {
  it('fails fast with the variable name on invalid input', () => {
    expect(() => loadEnv({ ...valid, PORT: 'abc' })).toThrow(/PORT/)
  })

  it('lists missing OAuth variables by name, never by value', () => {
    const run = () => loadEnv({ NODE_ENV: 'development', STORYBLOK_CLIENT_SECRET: 'top-secret' })
    expect(run).toThrow(/STORYBLOK_CLIENT_ID/)
    expect(run).toThrow(/APP_BASE_URL/)
    expect(run).toThrow(/SESSION_ENCRYPTION_KEY/)
    expect(run).not.toThrow(/top-secret/)
  })

  it('derives the redirect URI from the app origin', () => {
    expect(loadEnv(valid).OAUTH_REDIRECT_URI).toBe('http://localhost:5173/api/auth/callback')
  })

  it('accepts plain http only for localhost outside production', () => {
    expect(() => loadEnv({ ...valid, APP_BASE_URL: 'http://editorial.example.com' })).toThrow(
      /APP_BASE_URL: must use https/,
    )
    expect(() => loadEnv({ ...prod, APP_BASE_URL: 'http://localhost:5173' })).toThrow(
      /must use https/,
    )
    expect(loadEnv(prod).APP_BASE_URL).toBe('https://editorial.example.com')
  })

  it('rejects an app URL with a path', () => {
    expect(() => loadEnv({ ...valid, APP_BASE_URL: 'https://example.com/app' })).toThrow(
      /origin only/,
    )
  })

  it('requires a 32-byte session encryption key', () => {
    const shortKey = Buffer.alloc(16).toString('base64')
    expect(() => loadEnv({ ...valid, SESSION_ENCRYPTION_KEY: shortKey })).toThrow(/32 bytes/)
  })

  it('refuses the OAuth stand-in override in production', () => {
    expect(() =>
      loadEnv({ ...prod, STORYBLOK_OAUTH_ORIGIN_OVERRIDE: 'http://127.0.0.1:4010' }),
    ).toThrow(/STORYBLOK_OAUTH_ORIGIN_OVERRIDE/)
  })

  it('refuses a Personal Access Token in production, accepts it in development', () => {
    expect(() => loadEnv({ ...prod, STORYBLOK_PERSONAL_ACCESS_TOKEN: 'pat' })).toThrow(
      /STORYBLOK_PERSONAL_ACCESS_TOKEN/,
    )
    expect(
      loadEnv({ ...valid, STORYBLOK_PERSONAL_ACCESS_TOKEN: 'pat' }).STORYBLOK_PERSONAL_ACCESS_TOKEN,
    ).toBe('pat')
  })

  it('caps the Management API rate at the paid-plan limit of 6 per second', () => {
    expect(loadEnv(valid).MAPI_REQUESTS_PER_SECOND).toBe(3)
    expect(() => loadEnv({ ...valid, MAPI_REQUESTS_PER_SECOND: '7' })).toThrow(
      /MAPI_REQUESTS_PER_SECOND/,
    )
  })

  it('requires a TLS Redis in production, and allows the memory store elsewhere', () => {
    expect(() => loadEnv({ ...prod, REDIS_URL: undefined })).toThrow(
      /REDIS_URL: is required in production/,
    )
    expect(() => loadEnv({ ...prod, REDIS_URL: 'redis://redis.example.com:6379' })).toThrow(
      /REDIS_URL: must use rediss/,
    )
    expect(loadEnv(valid).REDIS_URL).toBeUndefined()
  })

  it('rejects a non-Redis URL without echoing it', () => {
    const run = () => loadEnv({ ...valid, REDIS_URL: 'https://user:hunter2@example.com' })
    expect(run).toThrow(/REDIS_URL: must start with redis/)
    expect(run).not.toThrow(/hunter2/)
  })
})
