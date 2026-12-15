import { describe, expect, it } from 'vitest'
import { contentAuditSchema } from '@routepilot/shared'
import { localeLabel } from './labels'
import { groupIssues, localeRows, ruleGroups } from './overview'
import { makeAudit, makeDetail } from '../test-support/fixtures'

describe('fixtures', () => {
  it('match the shared contract', () => {
    expect(contentAuditSchema.safeParse(makeAudit()).success).toBe(true)
  })
})

describe('ruleGroups', () => {
  it('lists every rule per category with story and issue counts', () => {
    const groups = ruleGroups(makeAudit().summary)
    expect(groups.map((g) => g.id)).toEqual(['seo', 'translation', 'completeness'])
    const translation = groups.find((g) => g.id === 'translation')
    expect(translation?.rows).toEqual([
      { rule: 'missing-translation', label: 'Not translated', stories: 2, issues: 4 },
      { rule: 'empty-translation', label: 'Empty translation', stories: 0, issues: 0 },
    ])
    // All nine rules appear, also those with zero.
    expect(groups.flatMap((g) => g.rows)).toHaveLength(9)
  })
})

describe('localeRows', () => {
  it('follows the space locale order with readable names', () => {
    expect(localeRows(makeAudit())).toEqual([
      { code: 'en', label: 'English (en)', issues: 3 },
      { code: 'de', label: 'German (de)', issues: 7 },
    ])
  })
})

describe('localeLabel', () => {
  it('keeps unknown or invalid codes as they are', () => {
    expect(localeLabel('xx')).toBe('xx')
    expect(localeLabel('not a locale')).toBe('not a locale')
  })
})

describe('groupIssues', () => {
  it('puts language-independent issues first, then languages, errors first', () => {
    const groups = groupIssues(makeDetail().issues, ['en', 'de'])
    expect(groups.map((g) => [g.title, g.issues.map((i) => i.path)])).toEqual([
      ['All languages', ['image']],
      ['German (de)', ['body.0.headline', 'name']],
    ])
  })

  it('keeps issues of a locale the space no longer lists', () => {
    const issues = makeDetail().issues.map((issue) => ({ ...issue, locale: 'fr' }))
    const groups = groupIssues(issues, ['en', 'de'])
    expect(groups.map((g) => g.locale)).toEqual(['fr'])
  })
})
