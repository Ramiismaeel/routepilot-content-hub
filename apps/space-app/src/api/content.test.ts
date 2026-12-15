import { describe, expect, it, vi } from 'vitest'
import { contentAuditUrl, fetchContentAudit, fetchStoryAudit } from './content'
import { jsonResponse, makeAudit, makeDetail, makeMeta } from '../test-support/fixtures'

const noFilters = { search: '', locale: '', status: '' } as const

describe('contentAuditUrl', () => {
  it('sends only pagination when no filter is set', () => {
    expect(contentAuditUrl(noFilters, { page: 1, perPage: 25 })).toBe(
      '/api/content-audit?page=1&perPage=25',
    )
  })

  it('trims and encodes the search and adds locale and status', () => {
    const url = contentAuditUrl(
      { search: '  fleet & co ', locale: 'de', status: 'incomplete' },
      { page: 2, perPage: 25 },
    )
    const params = new URL(url, 'http://x').searchParams
    expect(Object.fromEntries(params)).toEqual({
      page: '2',
      perPage: '25',
      search: 'fleet & co',
      locale: 'de',
      status: 'incomplete',
    })
  })

  it('omits a search of only spaces (the API would reject it)', () => {
    expect(
      contentAuditUrl({ ...noFilters, search: '   ' }, { page: 1, perPage: 25 }),
    ).not.toContain('search')
  })

  it('fails before sending a query the API would reject', () => {
    expect(() => contentAuditUrl(noFilters, { page: 1, perPage: 500 })).toThrow()
    expect(() =>
      contentAuditUrl({ ...noFilters, locale: 'german' }, { page: 1, perPage: 25 }),
    ).toThrow()
  })
})

describe('fetchContentAudit', () => {
  it('returns audit and pagination meta', async () => {
    const audit = makeAudit()
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(jsonResponse({ data: audit, meta: makeMeta() }))
    await expect(
      fetchContentAudit(noFilters, { page: 1, perPage: 25 }, { fetch: fetchMock }),
    ).resolves.toEqual({
      audit,
      meta: makeMeta(),
    })
  })

  it('treats a list without meta as a contract violation', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ data: makeAudit() }))
    await expect(
      fetchContentAudit(noFilters, { page: 1, perPage: 25 }, { fetch: fetchMock }),
    ).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
})

describe('fetchStoryAudit', () => {
  it('requests the story by id', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ data: makeDetail() }))
    await fetchStoryAudit(11, { fetch: fetchMock })
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/content-audit/11')
  })

  it('refuses an id that is not a positive integer', async () => {
    const fetchMock = vi.fn<typeof fetch>()
    await expect(fetchStoryAudit(0, { fetch: fetchMock })).rejects.toThrow(RangeError)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
