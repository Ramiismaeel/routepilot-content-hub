import { describe, expect, it } from 'vitest'
import { auditStory, routePilotAuditOptions, type StoryAudit } from '@routepilot/content-quality'
import type { ManagementApi, MapiStory } from '../src/adapters/storyblok-mapi/client.js'
import { AppError } from '../src/errors/app-error.js'
import { AuditCache } from '../src/modules/content-audit/audit-cache.js'
import {
  ContentAuditService,
  filterAudits,
} from '../src/modules/content-audit/content-audit.service.js'
import { cleanPage, emptyProduct, pageWithoutSeo } from './support/mapi-fixtures.js'

const SPACE_ID = 1
const audit = (story: MapiStory): StoryAudit => auditStory(story, routePilotAuditOptions)

/** An in-memory ManagementApi: no HTTP, counts story requests. */
function fakeApi(stories: MapiStory[], total = stories.length) {
  const calls: number[] = []
  const api: ManagementApi = {
    listStories: async () => ({ stories, total }),
    listAllStories: async (limit) => ({ stories: stories.slice(0, limit), total }),
    getStory: async (id) => {
      calls.push(id)
      const story = stories.find((s) => s.id === id)
      if (!story) throw new AppError('NOT_FOUND', 'Story not found in this space')
      return story
    },
  }
  return { api, calls }
}

const service = (maxStories = 100) =>
  new ContentAuditService({
    auditOptions: routePilotAuditOptions,
    cache: new AuditCache(),
    maxStories,
    concurrency: 2,
  })

describe('filterAudits', () => {
  const audits = [
    audit(cleanPage({ id: 1 })),
    audit(pageWithoutSeo({ id: 2 })),
    audit(emptyProduct({ id: 3 })),
  ]

  it('sorts incomplete first, then needs-attention, then ok', () => {
    expect(filterAudits(audits, {}).map((a) => a.status)).toEqual([
      'incomplete',
      'needs-attention',
      'ok',
    ])
  })

  it('keeps issues of the requested locale and issues without a locale', () => {
    const [product] = filterAudits(audits, { locale: 'de', contentType: 'product' })
    expect(product?.issues.every((i) => !i.locale || i.locale === 'de')).toBe(true)
    // missing-image and category have no locale; name/summary are en-only errors.
    expect(product?.counts.error).toBe(2)
  })

  it('searches name and full slug, case-insensitive', () => {
    expect(filterAudits(audits, { search: 'PRODUCTS/' }).map((a) => a.storyId)).toEqual([3])
  })
})

describe('ContentAuditService', () => {
  it('fetches only uncached story versions', async () => {
    const s = service()
    const stories = [cleanPage({ id: 1 }), pageWithoutSeo({ id: 2 })]
    const { api, calls } = fakeApi(stories)
    await s.auditSpace(api, SPACE_ID)
    await s.auditSpace(api, SPACE_ID)
    expect(calls).toEqual([1, 2])
  })

  it('does not share cached audits across spaces', async () => {
    const s = service()
    const { api, calls } = fakeApi([cleanPage({ id: 1 })])
    await s.auditSpace(api, 1)
    await s.auditSpace(api, 2)
    expect(calls).toEqual([1, 1])
  })

  it('fails the whole audit on errors other than NOT_FOUND', async () => {
    const s = service()
    const { api } = fakeApi([cleanPage({ id: 1 })])
    api.getStory = async () => {
      throw new AppError('UPSTREAM_ERROR', 'down')
    }
    await expect(s.auditSpace(api, SPACE_ID)).rejects.toMatchObject({ code: 'UPSTREAM_ERROR' })
  })

  it('reports truncation when the space has more stories than the limit', async () => {
    const s = service(1)
    const { api } = fakeApi([cleanPage({ id: 1 }), cleanPage({ id: 2 })])
    const space = await s.auditSpace(api, SPACE_ID)
    expect(space).toMatchObject({ storiesInSpace: 2, truncated: true })
    expect(space.audits).toHaveLength(1)
  })

  it('rejects unknown locales with VALIDATION_ERROR', () => {
    expect(() => service().assertKnownLocale('fr')).toThrow(AppError)
    expect(() => service().assertKnownLocale('de')).not.toThrow()
    expect(() => service().assertKnownLocale(undefined)).not.toThrow()
  })
})

describe('AuditCache', () => {
  it('drops the least recently used entry beyond its size', () => {
    const cache = new AuditCache(2)
    const a = audit(cleanPage({ id: 1 }))
    cache.set(1, 1, 't', a)
    cache.set(1, 2, 't', a)
    cache.get(1, 1, 't') // 1 is now the most recent
    cache.set(1, 3, 't', a)
    expect(cache.get(1, 2, 't')).toBeUndefined()
    expect(cache.get(1, 1, 't')).toBe(a)
    expect(cache.size).toBe(2)
  })

  it('treats a new updated_at as a different entry', () => {
    const cache = new AuditCache()
    cache.set(1, 1, '2026-12-14', audit(cleanPage({ id: 1 })))
    expect(cache.get(1, 1, '2026-12-15')).toBeUndefined()
  })
})
