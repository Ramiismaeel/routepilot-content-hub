import { describe, expect, it } from 'vitest'
import { summarize } from './summary.js'
import type { StoryAudit } from './types.js'

const audit = (status: StoryAudit['status'], issues: StoryAudit['issues']): StoryAudit => ({
  storyId: 1,
  name: 'x',
  fullSlug: 'x',
  contentType: 'page',
  status,
  issues,
  counts: { error: 0, warning: 0 },
})

describe('summarize', () => {
  it('counts stories by status, issues and stories by rule, issues by locale', () => {
    const base = { component: 'hero', path: 'body.0', message: '' }
    const summary = summarize(
      [
        audit('ok', []),
        audit('incomplete', [
          { ...base, rule: 'missing-image', severity: 'error' },
          { ...base, rule: 'missing-translation', severity: 'warning', locale: 'de' },
          { ...base, rule: 'missing-translation', severity: 'warning', locale: 'de' },
        ]),
        audit('needs-attention', [
          { ...base, rule: 'missing-translation', severity: 'warning', locale: 'de' },
        ]),
      ],
      ['en', 'de'],
    )
    expect(summary).toEqual({
      totalStories: 3,
      byStatus: { ok: 1, 'needs-attention': 1, incomplete: 1 },
      byRule: { 'missing-image': 1, 'missing-translation': 3 },
      // Two translation issues in one story count as one story.
      storiesByRule: { 'missing-image': 1, 'missing-translation': 2 },
      byLocale: { en: 1, de: 4 },
    })
  })
})
