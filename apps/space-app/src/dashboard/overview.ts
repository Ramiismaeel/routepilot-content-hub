import type { ContentAudit, IssueDto, RuleIdDto } from '@routepilot/shared'
import { CATEGORIES, RULES, localeLabel, rulesOf, type RuleCategory } from './labels'

export interface RuleRow {
  rule: RuleIdDto
  label: string
  /** Stories with at least one issue of this rule. */
  stories: number
  /** All issues of this rule (one story can have several, e.g. per language). */
  issues: number
}

export interface CategoryGroup {
  id: RuleCategory
  title: string
  rows: RuleRow[]
}

/**
 * Turns the API summary into the dashboard's "what needs work" groups. Every
 * rule is listed, also with zero, so editors see what was checked, not only
 * what failed. Nothing is computed from the current page of stories: the
 * summary always covers the whole audited space.
 */
export function ruleGroups(summary: ContentAudit['summary']): CategoryGroup[] {
  return CATEGORIES.map(({ id, title }) => ({
    id,
    title,
    rows: rulesOf(id).map((rule) => ({
      rule,
      label: RULES[rule].label,
      stories: summary.storiesByRule[rule] ?? 0,
      issues: summary.byRule[rule] ?? 0,
    })),
  }))
}

export interface LocaleRow {
  code: string
  label: string
  issues: number
}

export function localeRows(audit: ContentAudit): LocaleRow[] {
  return audit.scope.locales.map((code) => ({
    code,
    label: localeLabel(code),
    issues: audit.summary.byLocale[code] ?? 0,
  }))
}

export interface IssueGroup {
  /** null = issues that apply to every language. */
  locale: string | null
  title: string
  issues: IssueDto[]
}

/**
 * Groups a story's issues for the detail view: language-independent first,
 * then one group per language in the space's order; errors before warnings.
 */
export function groupIssues(issues: readonly IssueDto[], locales: readonly string[]): IssueGroup[] {
  const severityFirst = (a: IssueDto, b: IssueDto) =>
    Number(a.severity === 'warning') - Number(b.severity === 'warning') ||
    a.path.localeCompare(b.path)

  const keys = [null, ...locales, ...new Set(issues.map((i) => i.locale ?? null))]
  const seen = new Set<string | null>()
  const groups: IssueGroup[] = []
  for (const locale of keys) {
    if (seen.has(locale)) continue
    seen.add(locale)
    const inGroup = issues.filter((i) => (i.locale ?? null) === locale).sort(severityFirst)
    if (inGroup.length === 0) continue
    groups.push({
      locale,
      title: locale === null ? 'All languages' : localeLabel(locale),
      issues: inGroup,
    })
  }
  return groups
}
