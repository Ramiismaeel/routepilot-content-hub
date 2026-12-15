import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ClientError } from '@storyblok/management-api-client'
import {
  createManagementApiFactory,
  MAPI_PAGE_SIZE,
  toAppError,
  type MapiAccess,
} from '../src/adapters/storyblok-mapi/client.js'
import { AppError } from '../src/errors/app-error.js'
import { cleanPage, folder } from './support/mapi-fixtures.js'
import { startMapiStub, type MapiStub } from './support/mapi-stub.js'

const SPACE_ID = 297199924606612
const oauth: MapiAccess = {
  credential: { kind: 'oauth', token: 'oauth-token' },
  spaceId: SPACE_ID,
  region: 'eu',
}

let stub: MapiStub
beforeEach(async () => {
  stub = await startMapiStub(SPACE_ID)
})
afterEach(() => stub.close())

const api = (access = oauth, retryLimit = 0) =>
  createManagementApiFactory({ requestsPerSecond: 6, retryLimit, baseUrl: stub.baseUrl })(access)

describe('Management API adapter', () => {
  it('uses "Bearer <token>" for OAuth and the raw token for a PAT', async () => {
    await api().listStories({ page: 1, perPage: 10 })
    await api({ ...oauth, credential: { kind: 'personal', token: 'pat' } }).listStories({
      page: 1,
      perPage: 10,
    })
    expect(stub.requests.map((r) => r.authorization)).toEqual(['Bearer oauth-token', 'pat'])
  })

  it('walks all list pages and reports the total from the header', async () => {
    for (let id = 1; id <= MAPI_PAGE_SIZE + 5; id++) stub.stories.set(id, cleanPage({ id }))
    stub.stories.set(999, folder({ id: 999 }))
    const page = await api().listAllStories(1000)
    expect(page.stories).toHaveLength(MAPI_PAGE_SIZE + 5)
    expect(page.total).toBe(MAPI_PAGE_SIZE + 5)
    expect(stub.listRequests().map((r) => [r.query.get('page'), r.query.get('per_page')])).toEqual([
      ['1', '100'],
      ['2', '100'],
    ])
  })

  it('stops paging once the limit is reached', async () => {
    for (let id = 1; id <= MAPI_PAGE_SIZE + 5; id++) stub.stories.set(id, cleanPage({ id }))
    const page = await api().listAllStories(3)
    expect(page.stories.map((s) => s.id)).toEqual([1, 2, 3])
    expect(page.total).toBe(MAPI_PAGE_SIZE + 5)
    expect(stub.listRequests()).toHaveLength(1)
  })

  it('returns a story with content', async () => {
    stub.stories.set(5, cleanPage({ id: 5 }))
    const story = await api().getStory(5)
    expect(story.content.component).toBe('page')
  })

  it('turns an unreachable host into UPSTREAM_ERROR', async () => {
    const offline = createManagementApiFactory({
      requestsPerSecond: 6,
      retryLimit: 0,
      timeoutMs: 1_000,
      baseUrl: 'http://127.0.0.1:1',
    })(oauth)
    await expect(offline.getStory(1)).rejects.toMatchObject({ code: 'UPSTREAM_ERROR' })
  })
})

describe('toAppError', () => {
  const clientError = (status: number) =>
    new ClientError('x', { status, statusText: '', data: { error: 'raw upstream text' } })

  it.each([
    [401, 'UNAUTHENTICATED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [429, 'RATE_LIMITED'],
    [500, 'UPSTREAM_ERROR'],
    [0, 'UPSTREAM_ERROR'],
  ])('maps status %i to %s without copying the upstream message', (status, code) => {
    const error = toAppError(clientError(status))
    expect(error.code).toBe(code)
    expect(error.message).not.toContain('raw upstream text')
  })

  it('maps unknown errors (timeouts, TypeError from fetch) to UPSTREAM_ERROR', () => {
    expect(toAppError(new TypeError('fetch failed')).code).toBe('UPSTREAM_ERROR')
  })

  it('passes an AppError through', () => {
    const original = new AppError('NOT_FOUND', 'x')
    expect(toAppError(original)).toBe(original)
  })
})
