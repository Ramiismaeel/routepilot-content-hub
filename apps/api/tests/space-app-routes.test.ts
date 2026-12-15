import { afterEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { buildApp } from '../src/app.js'
import type { StaticAsset } from '../src/modules/space-app/assets.js'
import { SPACE_APP_CSP } from '../src/modules/space-app/space-app.routes.js'
import { testEnv } from './support/env.js'

/** Stands in for apps/space-app/dist, which the bundle embeds at build time. */
const ASSETS: StaticAsset[] = [
  {
    path: '/index.html',
    contentType: 'text/html; charset=utf-8',
    body: Buffer.from('<!doctype html><div id="app"></div>'),
  },
  {
    path: '/assets/index-abc123.js',
    contentType: 'text/javascript; charset=utf-8',
    body: Buffer.from('console.log(1)'),
  },
]

let app: FastifyInstance | undefined

afterEach(async () => {
  await app?.close()
  app = undefined
})

describe('Space App files served by the API', () => {
  it('serves the document at / with a CSP that only Storyblok may frame', async () => {
    app = await buildApp(testEnv(), { spaceAppAssets: ASSETS })
    const res = await app.inject({ method: 'GET', url: '/' })

    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8')
    expect(res.body).toContain('id="app"')
    expect(res.headers['content-security-policy']).toBe(SPACE_APP_CSP)
    expect(SPACE_APP_CSP).toContain('frame-ancestors https://app.storyblok.com')
    expect(SPACE_APP_CSP).not.toContain('unsafe-inline')
    expect(res.headers['cache-control']).toBe('no-cache')
    // The same as /index.html.
    const index = await app.inject({ method: 'GET', url: '/index.html' })
    expect(index.body).toBe(res.body)
  })

  it('caches hashed bundles for a year', async () => {
    app = await buildApp(testEnv(), { spaceAppAssets: ASSETS })
    const res = await app.inject({ method: 'GET', url: '/assets/index-abc123.js' })

    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toBe('text/javascript; charset=utf-8')
    expect(res.headers['cache-control']).toContain('immutable')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
  })

  it('keeps unknown paths on the JSON 404, and serves nothing at / in development', async () => {
    app = await buildApp(testEnv(), { spaceAppAssets: ASSETS })
    expect((await app.inject({ method: 'GET', url: '/assets/missing.js' })).statusCode).toBe(404)
    await app.close()

    app = await buildApp(testEnv())
    const res = await app.inject({ method: 'GET', url: '/' })
    expect(res.statusCode).toBe(404)
    expect(res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } })
  })
})
