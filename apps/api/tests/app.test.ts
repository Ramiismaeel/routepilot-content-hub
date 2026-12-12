import { afterEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { apiErrorSchema, healthResponseSchema } from '@routepilot/shared'
import { buildApp } from '../src/app.js'
import { loadEnv } from '../src/config/env.js'
import { AppError } from '../src/errors/app-error.js'

const env = loadEnv({ NODE_ENV: 'test', LOG_LEVEL: 'silent', APP_VERSION: '1.2.3' })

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

describe('loadEnv', () => {
  it('fails fast with the variable name on invalid input', () => {
    expect(() => loadEnv({ PORT: 'abc' })).toThrow(/PORT/)
  })
})
