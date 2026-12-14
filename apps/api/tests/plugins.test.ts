import { afterEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { apiErrorSchema, paginationQuerySchema, sessionResponseSchema } from '@routepilot/shared'
import { buildApp, type BuildOptions } from '../src/app.js'
import { loadEnv } from '../src/config/env.js'

const baseEnv = { NODE_ENV: 'test', LOG_LEVEL: 'silent' }

let app: FastifyInstance | undefined

async function start(env: Record<string, string> = {}, options?: BuildOptions) {
  app = await buildApp(loadEnv({ ...baseEnv, ...env }), options)
  return app
}

afterEach(async () => {
  await app?.close()
  app = undefined
})

describe('security headers', () => {
  it('sets them on success and error responses, with the request id of the envelope', async () => {
    const api = await start()
    const ok = await api.inject({ method: 'GET', url: '/api/health' })
    expect(ok.headers).toMatchObject({
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
    })

    const notFound = await api.inject({ method: 'GET', url: '/api/nope' })
    const { error } = apiErrorSchema.parse(notFound.json())
    expect(notFound.headers['x-request-id']).toBe(error.requestId)
  })

  it('ignores a request id sent by the client', async () => {
    const api = await start()
    const res = await api.inject({
      method: 'GET',
      url: '/api/health',
      headers: { 'x-request-id': 'attacker-chosen' },
    })
    expect(res.headers['x-request-id']).not.toBe('attacker-chosen')
  })
})

describe('GET /api/session', () => {
  it('answers 401 UNAUTHENTICATED without a session', async () => {
    const api = await start()
    const res = await api.inject({ method: 'GET', url: '/api/session' })

    expect(res.statusCode).toBe(401)
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('UNAUTHENTICATED')
  })

  it('returns the auth context once something has set it', async () => {
    const api = await start()
    // Stands in for the M6 session plugin, which sets request.auth from the cookie.
    api.addHook('onRequest', async (request) => {
      request.auth = {
        user: { id: 7, name: 'Rami' },
        space: { id: 297199924606612, name: 'RoutePilot' },
      }
    })
    const res = await api.inject({ method: 'GET', url: '/api/session' })

    expect(res.statusCode).toBe(200)
    expect(sessionResponseSchema.parse(res.json()).data.space.id).toBe(297199924606612)
  })
})

describe('request validation', () => {
  it('turns Zod errors into VALIDATION_ERROR with field paths and without the input', async () => {
    const api = await start()
    api.get('/api/test-list', async (request) => ({
      data: paginationQuerySchema.parse(request.query),
    }))

    const ok = await api.inject({ method: 'GET', url: '/api/test-list?page=2' })
    expect(ok.json()).toEqual({ data: { page: 2, perPage: 25 } })

    const bad = await api.inject({
      method: 'GET',
      url: '/api/test-list?page=0&perPage=secret-value',
    })
    expect(bad.statusCode).toBe(400)
    const { error } = apiErrorSchema.parse(bad.json())
    expect(error.code).toBe('VALIDATION_ERROR')
    expect((error.details as { path: string }[]).map((d) => d.path)).toEqual(['page', 'perPage'])
    expect(bad.body).not.toContain('secret-value')
  })
})

describe('rate limiting', () => {
  it('answers RATE_LIMITED in the error envelope after the limit, but never limits health', async () => {
    const api = await start({ RATE_LIMIT_PER_MINUTE: '2' })
    const call = () => api.inject({ method: 'GET', url: '/api/session' })

    expect((await call()).statusCode).toBe(401)
    expect((await call()).statusCode).toBe(401)
    const limited = await call()
    expect(limited.statusCode).toBe(429)
    expect(apiErrorSchema.parse(limited.json()).error.code).toBe('RATE_LIMITED')
    expect(limited.headers['retry-after']).toBeDefined()

    for (let i = 0; i < 5; i++) {
      expect((await api.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200)
    }
  })
})

describe('logging', () => {
  it('never writes OAuth codes, state or cookies to the log', async () => {
    const lines: string[] = []
    const api = await start(
      { LOG_LEVEL: 'info' },
      { logStream: { write: (line) => lines.push(line) } },
    )
    await api.inject({
      method: 'GET',
      url: '/api/auth/callback?code=secret-code&state=secret-state&space_id=1',
      headers: { cookie: '__Host-rp_tx=secret-cookie', authorization: 'secret-token' },
    })

    const log = lines.join('\n')
    expect(log).toContain('/api/auth/callback?code=[REDACTED]&state=[REDACTED]&space_id=1')
    for (const secret of ['secret-code', 'secret-state', 'secret-cookie', 'secret-token']) {
      expect(log).not.toContain(secret)
    }
  })
})
