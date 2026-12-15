import type { AuditSummary, StoryAudit } from './types.js'

/** Dashboard totals, computed from the audits instead of stored anywhere. */
export function summarize(audits: readonly StoryAudit[], locales: readonly string[]): AuditSummary {
  const summary: AuditSummary = {
    totalStories: audits.length,
    byStatus: { ok: 0, 'needs-attention': 0, incomplete: 0 },
    byRule: {},
    storiesByRule: {},
    byLocale: Object.fromEntries(locales.map((l) => [l, 0])),
  }
  for (const audit of audits) {
    summary.byStatus[audit.status]++
    for (const issue of audit.issues) {
      summary.byRule[issue.rule] = (summary.byRule[issue.rule] ?? 0) + 1
      for (const locale of issue.locale ? [issue.locale] : locales) {
        summary.byLocale[locale] = (summary.byLocale[locale] ?? 0) + 1
      }
    }
    for (const rule of new Set(audit.issues.map((issue) => issue.rule))) {
      summary.storiesByRule[rule] = (summary.storiesByRule[rule] ?? 0) + 1
    }
  }
  return summary
}
