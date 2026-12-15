import type { ContentAudit, PaginationMeta, StoryAuditDetail } from '@routepilot/shared'

/** Shapes as GET /api/content-audit returns them; validated by the shared schema in tests. */
export function makeAudit(overrides: Partial<ContentAudit> = {}): ContentAudit {
  return {
    summary: {
      totalStories: 3,
      byStatus: { ok: 1, 'needs-attention': 1, incomplete: 1 },
      byRule: { 'missing-seo-title': 2, 'missing-translation': 4, 'missing-image': 1 },
      storiesByRule: { 'missing-seo-title': 1, 'missing-translation': 2, 'missing-image': 1 },
      byLocale: { en: 3, de: 7 },
    },
    scope: { storiesInSpace: 3, audited: 3, truncated: false, locales: ['en', 'de'] },
    stories: [
      {
        storyId: 11,
        name: 'Fleet Tracking',
        fullSlug: 'products/fleet-tracking',
        contentType: 'product',
        status: 'incomplete',
        counts: { error: 1, warning: 2 },
        rules: ['missing-image', 'missing-translation'],
      },
      {
        storyId: 12,
        name: 'Home',
        fullSlug: 'home',
        contentType: 'page',
        status: 'needs-attention',
        counts: { error: 0, warning: 3 },
        rules: ['missing-seo-title', 'missing-translation'],
      },
      {
        storyId: 13,
        name: 'About',
        fullSlug: 'about',
        contentType: 'page',
        status: 'ok',
        counts: { error: 0, warning: 0 },
        rules: [],
      },
    ],
    ...overrides,
  }
}

export function makeMeta(overrides: Partial<PaginationMeta> = {}): PaginationMeta {
  return { page: 1, perPage: 25, total: 3, ...overrides }
}

export function makeDetail(overrides: Partial<StoryAuditDetail> = {}): StoryAuditDetail {
  return {
    storyId: 11,
    name: 'Fleet Tracking',
    fullSlug: 'products/fleet-tracking',
    contentType: 'product',
    status: 'incomplete',
    counts: { error: 1, warning: 2 },
    issues: [
      {
        rule: 'missing-translation',
        severity: 'warning',
        locale: 'de',
        component: 'product',
        field: 'name',
        path: 'name',
        message: 'name is not translated to de',
      },
      {
        rule: 'missing-image',
        severity: 'error',
        component: 'product',
        field: 'image',
        path: 'image',
        message: 'image is required',
      },
      {
        rule: 'missing-translation',
        severity: 'warning',
        locale: 'de',
        component: 'hero',
        blockUid: 'abc',
        field: 'headline',
        path: 'body.0.headline',
        message: 'headline is not translated to de',
      },
    ],
    published: true,
    unpublishedChanges: true,
    updatedAt: '2026-12-14T09:30:00.000Z',
    ...overrides,
  }
}

export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}
