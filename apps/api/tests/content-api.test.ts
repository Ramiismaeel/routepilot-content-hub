/**
 * The content endpoints end to end: Fastify (inject) signed in through the
 * LOCAL OAuth STAND-IN, talking to a LOCAL Management API STUB over real HTTP
 * through the official @storyblok/management-api-client.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import {
  apiErrorSchema,
  contentAuditResponseSchema,
  storiesResponseSchema,
  storyAuditDetailResponseSchema,
} from '@routepilot/shared'
import { startOAuthStandIn, type StandIn } from '../dev/oauth-stand-in.js'
import { buildApp } from '../src/app.js'
import { cleanPage, emptyProduct, folder, pageWithoutSeo } from './support/mapi-fixtures.js'
import { startMapiStub, type MapiStub } from './support/mapi-stub.js'
import { signIn } from './support/sign-in.js'
import { TEST_OAUTH, testEnv } from './support/env.js'

const SPACE = { id: 297199924606612, name: 'RoutePilot' }

let standIn: StandIn
let mapi: MapiStub
let app: FastifyInstance
let logs: string[]

async function startApp(overrides: Record<string, string> = {}) {
  logs = []
  app = await buildApp(
    testEnv({
      STORYBLOK_OAUTH_ORIGIN_OVERRIDE: standIn.origin,
      LOG_LEVEL: 'info',
      // The paid-plan rate keeps the client's (real) limiter from slowing tests down.
      MAPI_REQUESTS_PER_SECOND: '6',
      ...overrides,
    }),
    { managementApiBaseUrl: mapi.baseUrl, logStream: { write: (line) => logs.push(line) } },
  )
  const sid = await signIn(app)
  const get = (url: string) => app.inject({ method: 'GET', url, cookies: { rp_sid: sid } })
  return { sid, get }
}

beforeEach(async () => {
  standIn = await startOAuthStandIn({
    clientId: TEST_OAUTH.STORYBLOK_CLIENT_ID,
    clientSecret: TEST_OAUTH.STORYBLOK_CLIENT_SECRET,
    redirectUri: `${TEST_OAUTH.APP_BASE_URL}/api/auth/callback`,
    space: SPACE,
    user: { id: 7, friendly_name: 'Rami' },
    autoApprove: true,
  })
  mapi = await startMapiStub(SPACE.id, [
    cleanPage({ id: 1 }),
    pageWithoutSeo({ id: 2 }),
    emptyProduct({ id: 3 }),
    folder({ id: 4 }),
  ])
})

afterEach(async () => {
  await app?.close()
  await standIn.close()
  await mapi.close()
})

describe('authentication', () => {
  it.each(['/api/stories', '/api/content-audit', '/api/content-audit/1'])(
    '%s answers 401 without a session and never calls Storyblok',
    async (url) => {
      await startApp()
      const res = await app.inject({ method: 'GET', url })
      expect(res.statusCode).toBe(401)
      expect(apiErrorSchema.parse(res.json()).error.code).toBe('UNAUTHENTICATED')
      expect(mapi.requests).toHaveLength(0)
    },
  )

  it("sends the editor's OAuth token as Bearer, for the session's space only", async () => {
    const { get } = await startApp()
    await get('/api/stories')
    expect(mapi.requests).toHaveLength(1)
    expect(mapi.requests[0]?.path).toBe(`/v1/spaces/${SPACE.id}/stories`)
    expect(mapi.requests[0]?.authorization).toMatch(/^Bearer \S+$/)
  })
})

describe('GET /api/stories', () => {
  it('returns one page of stories without folders, with pagination meta', async () => {
    const { get } = await startApp()
    const res = await get('/api/stories?page=1&perPage=2')
    expect(res.statusCode).toBe(200)
    const body = storiesResponseSchema.parse(res.json())
    expect(body.data.map((s) => s.id)).toEqual([1, 2])
    expect(body.data[0]).toEqual({
      id: 1,
      name: 'About us',
      fullSlug: 'about',
      contentType: 'page',
      published: true,
      unpublishedChanges: false,
      updatedAt: '2026-12-14T10:00:00.000Z',
    })
    expect(body.meta).toEqual({ page: 1, perPage: 2, total: 3 })
    expect(Object.fromEntries(mapi.requests[0]?.query ?? [])).toEqual({
      page: '1',
      per_page: '2',
      story_only: 'true',
    })
  })

  it('forwards the search term to the Management API', async () => {
    const { get } = await startApp()
    const body = storiesResponseSchema.parse((await get('/api/stories?search=fleet')).json())
    expect(body.data.map((s) => s.name)).toEqual(['Fleet Manager'])
    expect(mapi.requests[0]?.query.get('search')).toBe('fleet')
  })

  it.each(['perPage=101', 'page=0', 'search='])(
    'rejects %s with 400 before calling Storyblok',
    async (q) => {
      const { get } = await startApp()
      const res = await get(`/api/stories?${q}`)
      expect(res.statusCode).toBe(400)
      expect(apiErrorSchema.parse(res.json()).error.code).toBe('VALIDATION_ERROR')
      expect(mapi.requests).toHaveLength(0)
    },
  )
})

describe('GET /api/content-audit', () => {
  it('audits every story and returns summary, scope and a sorted list', async () => {
    const { get } = await startApp()
    const res = await get('/api/content-audit')
    expect(res.statusCode).toBe(200)
    const { data, meta } = contentAuditResponseSchema.parse(res.json())

    expect(data.summary.totalStories).toBe(3)
    expect(data.summary.byStatus).toEqual({ ok: 1, 'needs-attention': 1, incomplete: 1 })
    expect(data.scope).toEqual({
      storiesInSpace: 3,
      audited: 3,
      truncated: false,
      locales: ['en', 'de'],
    })
    // Most severe first.
    expect(data.stories.map((s) => s.status)).toEqual(['incomplete', 'needs-attention', 'ok'])
    expect(data.stories[0]?.rules).toContain('missing-required-field')
    expect(meta).toEqual({ page: 1, perPage: 25, total: 3 })
    // One list request plus one request per story (the list has no content).
    expect(mapi.listRequests()).toHaveLength(1)
    expect(mapi.storyRequests()).toHaveLength(3)
  })

  it('reuses cached audits and refetches only stories whose updated_at changed', async () => {
    const { get } = await startApp()
    await get('/api/content-audit')
    expect(mapi.storyRequests()).toHaveLength(3)

    await get('/api/content-audit')
    expect(mapi.storyRequests()).toHaveLength(3)

    const fixed = cleanPage({ id: 2, name: 'Home', updated_at: '2026-12-15T08:00:00.000Z' })
    mapi.stories.set(2, fixed)
    const { data } = contentAuditResponseSchema.parse((await get('/api/content-audit')).json())
    expect(mapi.storyRequests()).toHaveLength(4)
    expect(mapi.storyRequests().at(-1)?.path).toMatch(/\/stories\/2$/)
    expect(data.summary.byStatus).toEqual({ ok: 2, 'needs-attention': 0, incomplete: 1 })
  })

  it('filters by status, content type and search; meta.total counts the filtered list', async () => {
    const { get } = await startApp()
    const byStatus = contentAuditResponseSchema.parse(
      (await get('/api/content-audit?status=needs-attention')).json(),
    )
    expect(byStatus.data.stories.map((s) => s.storyId)).toEqual([2])
    expect(byStatus.meta?.total).toBe(1)
    // The summary always covers the whole space.
    expect(byStatus.data.summary.totalStories).toBe(3)

    const byType = contentAuditResponseSchema.parse(
      (await get('/api/content-audit?contentType=product')).json(),
    )
    expect(byType.data.stories.map((s) => s.storyId)).toEqual([3])

    const bySearch = contentAuditResponseSchema.parse(
      (await get('/api/content-audit?search=ABOUT')).json(),
    )
    expect(bySearch.data.stories.map((s) => s.storyId)).toEqual([1])
  })

  it('re-evaluates status per locale', async () => {
    const product = emptyProduct({ id: 3 })
    // Only the German name is switched on but empty; everything else is fine.
    mapi.stories.set(3, {
      ...product,
      content: {
        _uid: 'p',
        component: 'product',
        name: 'Fleet Manager',
        name__i18n__de: '',
        summary: 'Plan routes.',
        summary__i18n__de: 'Routen planen.',
        image: {
          id: 1,
          filename: 'https://a.storyblok.com/f/1/x.png',
          alt: 'Truck',
          fieldtype: 'asset',
        },
        category: 'fleet_management',
        seo_title: 'Fleet Manager',
        seo_title__i18n__de: 'Flottenmanager',
        seo_description: 'Manage fleets.',
        seo_description__i18n__de: 'Flotten verwalten.',
      },
    })
    const { get } = await startApp()
    const en = contentAuditResponseSchema.parse(
      (await get('/api/content-audit?locale=en&contentType=product')).json(),
    )
    const de = contentAuditResponseSchema.parse(
      (await get('/api/content-audit?locale=de&contentType=product')).json(),
    )
    expect(en.data.stories[0]?.status).toBe('ok')
    expect(de.data.stories[0]).toMatchObject({ status: 'incomplete', rules: ['empty-translation'] })
  })

  it('rejects a locale the space does not have, before calling Storyblok', async () => {
    const { get } = await startApp()
    const res = await get('/api/content-audit?locale=fr')
    expect(res.statusCode).toBe(400)
    expect(apiErrorSchema.parse(res.json()).error.details).toEqual([
      { path: 'locale', message: 'must be one of: en, de' },
    ])
    expect(mapi.requests).toHaveLength(0)
  })

  it('paginates the filtered list', async () => {
    const { get } = await startApp()
    const { data, meta } = contentAuditResponseSchema.parse(
      (await get('/api/content-audit?page=2&perPage=2')).json(),
    )
    expect(data.stories.map((s) => s.storyId)).toEqual([1])
    expect(meta).toEqual({ page: 2, perPage: 2, total: 3 })
  })

  it('stops at AUDIT_MAX_STORIES and reports the audit as truncated', async () => {
    const { get } = await startApp({ AUDIT_MAX_STORIES: '2' })
    const { data } = contentAuditResponseSchema.parse((await get('/api/content-audit')).json())
    expect(data.scope).toMatchObject({ storiesInSpace: 3, audited: 2, truncated: true })
    expect(mapi.storyRequests()).toHaveLength(2)
  })

  it('has its own, stricter per-session rate limit', async () => {
    const { get } = await startApp({ AUDIT_RATE_LIMIT_PER_MINUTE: '2' })
    expect((await get('/api/content-audit')).statusCode).toBe(200)
    expect((await get('/api/content-audit')).statusCode).toBe(200)
    const limited = await get('/api/content-audit')
    expect(limited.statusCode).toBe(429)
    expect(apiErrorSchema.parse(limited.json()).error.code).toBe('RATE_LIMITED')
    // Other endpoints keep the global limit.
    expect((await get('/api/stories')).statusCode).toBe(200)
    // Another session has its own budget.
    const other = await signIn(app)
    const res = await app.inject({
      method: 'GET',
      url: '/api/content-audit',
      cookies: { rp_sid: other },
    })
    expect(res.statusCode).toBe(200)
  })

  it('skips a story deleted between the list and its own request', async () => {
    const { get } = await startApp()
    mapi.override((path) =>
      path.endsWith('/stories/2') ? { status: 404, body: { error: 'Not found' } } : undefined,
    )
    const { data } = contentAuditResponseSchema.parse((await get('/api/content-audit')).json())
    expect(data.scope.audited).toBe(2)
  })
})

describe('GET /api/content-audit/:storyId', () => {
  it('returns the full validation result with publishing state', async () => {
    mapi.stories.set(2, pageWithoutSeo({ id: 2, unpublished_changes: true }))
    const { get } = await startApp()
    const res = await get('/api/content-audit/2')
    expect(res.statusCode).toBe(200)
    const { data } = storyAuditDetailResponseSchema.parse(res.json())
    expect(data).toMatchObject({
      storyId: 2,
      contentType: 'page',
      status: 'needs-attention',
      counts: { error: 0, warning: 4 },
      published: true,
      unpublishedChanges: true,
    })
    expect(data.issues[0]).toMatchObject({
      rule: 'missing-seo-title',
      locale: 'en',
      path: 'seo_title',
    })
    expect(mapi.requests.map((r) => r.path)).toEqual([`/v1/spaces/${SPACE.id}/stories/2`])
  })

  it.each([
    ['an unknown story', '/api/content-audit/999'],
    ['a folder', '/api/content-audit/4'],
  ])('answers 404 for %s', async (_, url) => {
    const { get } = await startApp()
    const res = await get(url)
    expect(res.statusCode).toBe(404)
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('NOT_FOUND')
  })

  it.each(['abc', '0', '-1', '1.5', '12345678901234567'])(
    'rejects storyId %s with 400',
    async (id) => {
      const { get } = await startApp()
      const res = await get(`/api/content-audit/${id}`)
      expect(res.statusCode).toBe(400)
      expect(mapi.requests).toHaveLength(0)
    },
  )
})

describe('Management API failures', () => {
  it.each([
    [500, 502, 'UPSTREAM_ERROR'],
    [401, 401, 'UNAUTHENTICATED'],
    [403, 403, 'FORBIDDEN'],
  ])('maps a Storyblok %i to %i %s', async (upstream, status, code) => {
    const { get } = await startApp()
    mapi.override(() => ({
      status: upstream,
      body: { error: 'upstream detail with secret-ish text' },
    }))
    const res = await get('/api/stories')
    expect(res.statusCode).toBe(status)
    const body = apiErrorSchema.parse(res.json())
    expect(body.error.code).toBe(code)
    expect(res.body).not.toContain('secret-ish')
  })

  it('retries a 429 and then answers RATE_LIMITED', async () => {
    const { get } = await startApp()
    mapi.override(() => ({ status: 429, headers: { 'retry-after': '0' } }))
    const res = await get('/api/stories')
    expect(res.statusCode).toBe(429)
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('RATE_LIMITED')
    // First attempt plus two retries.
    expect(mapi.requests).toHaveLength(3)
  })

  it('treats a malformed 200 as an upstream error, not as a client validation error', async () => {
    const { get } = await startApp()
    mapi.override(() => ({ status: 200, body: { stories: [{ id: 'not-a-number' }] } }))
    const res = await get('/api/stories')
    expect(res.statusCode).toBe(502)
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('UPSTREAM_ERROR')
  })

  it('never logs the access token', async () => {
    const { get } = await startApp()
    await get('/api/stories')
    const token = mapi.requests[0]?.authorization?.replace('Bearer ', '') ?? ''
    expect(token.length).toBeGreaterThan(10)
    mapi.override(() => ({ status: 500 }))
    await get('/api/content-audit')
    expect(logs.join('\n')).not.toContain(token)
  })
})

describe('dev mode with a Personal Access Token', () => {
  it('sends the raw PAT (no Bearer prefix) and still requires a session', async () => {
    const { get } = await startApp({ STORYBLOK_PERSONAL_ACCESS_TOKEN: 'test-pat-not-real' })
    expect(logs.join('\n')).toContain('DEV MODE')

    const anonymous = await app.inject({ method: 'GET', url: '/api/stories' })
    expect(anonymous.statusCode).toBe(401)

    expect((await get('/api/stories')).statusCode).toBe(200)
    expect(mapi.requests.map((r) => r.authorization)).toEqual(['test-pat-not-real'])
    expect(logs.join('\n')).not.toContain('test-pat-not-real')
  })
})
