import {
  auditStory,
  statusOf,
  summarize,
  type AuditOptions,
  type StoryAudit,
} from '@routepilot/content-quality'
import type {
  ContentAudit,
  ContentAuditQuery,
  StoryAuditDetail,
  StoryAuditListItem,
} from '@routepilot/shared'
import type { ManagementApi, MapiStory } from '../../adapters/storyblok-mapi/client.js'
import { AppError } from '../../errors/app-error.js'
import { mapWithConcurrency } from '../../lib/concurrency.js'
import type { AuditCache } from './audit-cache.js'

export interface ContentAuditServiceOptions {
  auditOptions: AuditOptions
  cache: AuditCache
  /** Upper bound of stories audited per request (cost and time guard). */
  maxStories: number
  /** Story requests in flight at once. */
  concurrency: number
}

export interface SpaceAudit {
  audits: StoryAudit[]
  storiesInSpace: number
  truncated: boolean
}

/**
 * Connects the Management API to the content quality engine. Knows nothing
 * about HTTP: routes call it with a ManagementApi bound to the current user.
 *
 * Data flow for a space audit:
 *   list stories (pages of 100, no content)
 *   -> for each story: cached audit for (space, id, updated_at)?
 *        yes: reuse it
 *        no:  fetch the story with content, run auditStory, cache
 *   -> summary and filtered list are computed from the audits on every request
 */
export class ContentAuditService {
  readonly #o: ContentAuditServiceOptions

  constructor(options: ContentAuditServiceOptions) {
    this.#o = options
  }

  async auditSpace(api: ManagementApi, spaceId: number): Promise<SpaceAudit> {
    const { stories, total } = await api.listAllStories(this.#o.maxStories)

    const audits = await mapWithConcurrency(stories, this.#o.concurrency, async (item) => {
      const cached = this.#o.cache.get(spaceId, item.id, item.updated_at)
      if (cached) return cached
      try {
        return this.#auditAndCache(spaceId, await api.getStory(item.id))
      } catch (error) {
        // Deleted between the list and the story request: not an audit failure.
        if (error instanceof AppError && error.code === 'NOT_FOUND') return null
        throw error
      }
    })

    const found = audits.filter((audit): audit is StoryAudit => audit !== null)
    return {
      audits: found,
      storiesInSpace: Math.max(total, stories.length),
      truncated: total > stories.length,
    }
  }

  async auditOne(api: ManagementApi, spaceId: number, storyId: number): Promise<StoryAuditDetail> {
    const story = await api.getStory(storyId)
    if (story.is_folder) throw new AppError('NOT_FOUND', 'Story not found in this space')
    const audit = this.#auditAndCache(spaceId, story)
    return {
      ...audit,
      published: story.published,
      unpublishedChanges: story.unpublished_changes ?? false,
      updatedAt: story.updated_at,
    }
  }

  /**
   * The query schema only checks the locale format; whether the space knows
   * the locale is checked here, before any Management API request is made.
   */
  assertKnownLocale(locale: string | undefined): void {
    const locales = this.#o.auditOptions.locales
    if (locale && !locales.includes(locale)) {
      throw new AppError('VALIDATION_ERROR', 'Request validation failed', [
        { path: 'locale', message: `must be one of: ${locales.join(', ')}` },
      ])
    }
  }

  /** Builds the GET /api/content-audit payload: unfiltered summary, filtered page. */
  report(space: SpaceAudit, query: ContentAuditQuery): { data: ContentAudit; total: number } {
    const locales = this.#o.auditOptions.locales
    const filtered = filterAudits(space.audits, query)
    const start = (query.page - 1) * query.perPage
    return {
      data: {
        summary: summarize(space.audits, locales),
        scope: {
          storiesInSpace: space.storiesInSpace,
          audited: space.audits.length,
          truncated: space.truncated,
          locales: [...locales],
        },
        stories: filtered.slice(start, start + query.perPage).map(toListItem),
      },
      total: filtered.length,
    }
  }

  #auditAndCache(spaceId: number, story: MapiStory): StoryAudit {
    const audit = auditStory(
      { id: story.id, name: story.name, full_slug: story.full_slug, content: story.content },
      this.#o.auditOptions,
    )
    this.#o.cache.set(spaceId, story.id, story.updated_at, audit)
    return audit
  }
}

const STATUS_ORDER = { incomplete: 0, 'needs-attention': 1, ok: 2 } as const

/**
 * Applies the dashboard filters. Pure, so it is unit tested without HTTP.
 *
 * With a locale, each story is re-evaluated for that locale only: issues of
 * other locales are dropped (issues without a locale apply everywhere), and
 * status and counts are recomputed. "Incomplete in German" then means exactly
 * that, not "incomplete in some language".
 *
 * Order: most severe first (incomplete, needs attention, ok), then most
 * errors, then name, so the list starts with what needs work.
 */
export function filterAudits(
  audits: readonly StoryAudit[],
  query: Pick<ContentAuditQuery, 'locale' | 'status' | 'contentType' | 'search'>,
): StoryAudit[] {
  const search = query.search?.toLowerCase()
  return audits
    .map((audit) => (query.locale ? forLocale(audit, query.locale) : audit))
    .filter((audit) => !query.status || audit.status === query.status)
    .filter((audit) => !query.contentType || audit.contentType === query.contentType)
    .filter(
      (audit) =>
        !search ||
        audit.name.toLowerCase().includes(search) ||
        audit.fullSlug.toLowerCase().includes(search),
    )
    .sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
        b.counts.error - a.counts.error ||
        a.name.localeCompare(b.name),
    )
}

function forLocale(audit: StoryAudit, locale: string): StoryAudit {
  const issues = audit.issues.filter((issue) => !issue.locale || issue.locale === locale)
  return {
    ...audit,
    issues,
    status: statusOf(issues),
    counts: {
      error: issues.filter((i) => i.severity === 'error').length,
      warning: issues.filter((i) => i.severity === 'warning').length,
    },
  }
}

function toListItem(audit: StoryAudit): StoryAuditListItem {
  return {
    storyId: audit.storyId,
    name: audit.name,
    fullSlug: audit.fullSlug,
    contentType: audit.contentType,
    status: audit.status,
    counts: audit.counts,
    rules: [...new Set(audit.issues.map((issue) => issue.rule))],
  }
}
