import { afterEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { apiErrorSchema, healthResponseSchema, readinessResponseSchema } from '@routepilot/shared'
import { buildApp } from '../src/app.js'
import { AppError } from '../src/errors/app-error.js'
import { MemoryStore } from '../src/session/store.js'
import { testEnv } from './support/env.js'

const env = testEnv({ APP_VERSION: '1.2.3' })

let app: FastifyInstance | undefined

afterEach(async () => {
  await app?.close()
  app = undefined
})

describe('GET /api/health', () => {
  it('returns the success envelope with the app version', async () => {
    app = await buildApp(env)
    const res = await app.inject({ method: 'GET', url: '/api/health' })

    expect(res.statusCode).toBe(200)
    const body = healthResponseSchema.parse(res.json())
    expect(body.data).toEqual({ status: 'ok', version: '1.2.3' })
  })
})

describe('GET /api/health/ready', () => {
  it('reports the store in use when it answers', async () => {
    app = await buildApp(env)
    const res = await app.inject({ method: 'GET', url: '/api/health/ready' })

    expect(res.statusCode).toBe(200)
    expect(readinessResponseSchema.parse(res.json()).data).toEqual({
      status: 'ready',
      store: 'memory',
    })
  })

  it('answers 503 SERVICE_UNAVAILABLE when the store does not', async () => {
    class DownStore extends MemoryStore {
      override async ping(): Promise<void> {
        throw new AppError('SERVICE_UNAVAILABLE', 'Session storage is unavailable.')
      }
    }
    app = await buildApp(env, { store: new DownStore() })
    const res = await app.inject({ method: 'GET', url: '/api/health/ready' })

    expect(res.statusCode).toBe(503)
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('SERVICE_UNAVAILABLE')
    // Liveness is unaffected: the process itself is fine.
    expect((await app.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200)
  })

  it.runIf(Boolean(process.env.TEST_REDIS_URL))('uses Redis when REDIS_URL is set', async () => {
    app = await buildApp(
      testEnv({ REDIS_URL: process.env.TEST_REDIS_URL ?? '', REDIS_KEY_PREFIX: 'test:app:' }),
    )
    const res = await app.inject({ method: 'GET', url: '/api/health/ready' })
    expect(readinessResponseSchema.parse(res.json()).data.store).toBe('redis')
  })
})

describe('error handling', () => {
  it('returns NOT_FOUND in the error envelope for unknown routes', async () => {
    app = await buildApp(env)
    const res = await app.inject({ method: 'GET', url: '/api/nope' })

    expect(res.statusCode).toBe(404)
    const body = apiErrorSchema.parse(res.json())
    expect(body.error.code).toBe('NOT_FOUND')
    expect(body.error.requestId).toBeTruthy()
  })

  it('passes AppError code, status and message through to the client', async () => {
    app = await buildApp(env)
    app.get('/boom-forbidden', async () => {
      throw new AppError('FORBIDDEN', 'Space mismatch')
    })
    const res = await app.inject({ method: 'GET', url: '/boom-forbidden' })

    expect(res.statusCode).toBe(403)
    expect(apiErrorSchema.parse(res.json()).error).toMatchObject({
      code: 'FORBIDDEN',
      message: 'Space mismatch',
    })
  })

  it('hides internal details of unexpected errors', async () => {
    app = await buildApp(env)
    app.get('/boom-internal', async () => {
      throw new Error('database password is hunter2')
    })
    const res = await app.inject({ method: 'GET', url: '/boom-internal' })

    expect(res.statusCode).toBe(500)
    const body = apiErrorSchema.parse(res.json())
    expect(body.error.code).toBe('INTERNAL_ERROR')
    expect(res.body).not.toContain('hunter2')
  })

  it('maps malformed JSON bodies to BAD_REQUEST', async () => {
    app = await buildApp(env)
    app.post('/echo', async (req) => req.body)
    const res = await app.inject({
      method: 'POST',
      url: '/echo',
      headers: { 'content-type': 'application/json' },
      payload: '{not json',
    })

    expect(res.statusCode).toBe(400)
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('BAD_REQUEST')
  })
})
