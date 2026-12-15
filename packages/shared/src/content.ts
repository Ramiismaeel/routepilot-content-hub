import { z } from 'zod'
import { apiSuccessSchema } from './api-envelope.js'
import { paginationQuerySchema } from './pagination.js'

/**
 * Contract of the content endpoints (M7):
 *   GET /api/stories
 *   GET /api/content-audit
 *   GET /api/content-audit/:storyId
 *
 * The audit shapes mirror the types of packages/content-quality. They are
 * repeated here as Zod schemas because the Space App needs runtime validation
 * and should not pull in the engine; the API assigns engine results to these
 * types, so the compiler reports any drift between the two.
 */

const searchTerm = z.string().trim().min(1).max(100)

// ---------- GET /api/stories ----------

export const storiesQuerySchema = paginationQuerySchema.extend({
  /** Matches story name, slug or full slug (Management API `search`). */
  search: searchTerm.optional(),
})
export type StoriesQuery = z.infer<typeof storiesQuerySchema>

export const storySummarySchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  fullSlug: z.string(),
  /** Technical name of the content type, e.g. `page`. Null if Storyblok did not send it. */
  contentType: z.string().nullable(),
  published: z.boolean(),
  /** Saved changes that are not published yet. */
  unpublishedChanges: z.boolean(),
  updatedAt: z.string(),
})
export type StorySummary = z.infer<typeof storySummarySchema>

export const storiesResponseSchema = apiSuccessSchema(z.array(storySummarySchema))

// ---------- Audit building blocks ----------

export const ruleIdSchema = z.enum([
  'missing-required-field',
  'missing-image',
  'missing-alt-text',
  'missing-seo-title',
  'missing-meta-description',
  'missing-translation',
  'empty-translation',
  'empty-heading',
  'extra-h1',
])
export type RuleIdDto = z.infer<typeof ruleIdSchema>

export const severitySchema = z.enum(['error', 'warning'])
export const storyStatusSchema = z.enum(['ok', 'needs-attention', 'incomplete'])
export type StoryStatusDto = z.infer<typeof storyStatusSchema>

export const issueSchema = z.object({
  rule: ruleIdSchema,
  severity: severitySchema,
  locale: z.string().optional(),
  component: z.string(),
  blockUid: z.string().optional(),
  field: z.string().optional(),
  path: z.string(),
  message: z.string(),
})
export type IssueDto = z.infer<typeof issueSchema>

const countsSchema = z.object({
  error: z.number().int().nonnegative(),
  warning: z.number().int().nonnegative(),
})

export const auditSummarySchema = z.object({
  totalStories: z.number().int().nonnegative(),
  byStatus: z.record(storyStatusSchema, z.number().int().nonnegative()),
  /** Issues per rule. */
  byRule: z.partialRecord(ruleIdSchema, z.number().int().nonnegative()),
  /** Stories with at least one issue of the rule; what the dashboard cards show. */
  storiesByRule: z.partialRecord(ruleIdSchema, z.number().int().nonnegative()),
  byLocale: z.record(z.string(), z.number().int().nonnegative()),
})
export type AuditSummaryDto = z.infer<typeof auditSummarySchema>

// ---------- GET /api/content-audit ----------

export const contentAuditQuerySchema = paginationQuerySchema.extend({
  /** Only issues for this locale (plus issues that apply to every locale). */
  locale: z
    .string()
    .regex(/^[a-z]{2}(-[a-z]{2})?$/, 'must be a locale code such as en or de')
    .optional(),
  status: storyStatusSchema.optional(),
  contentType: z
    .string()
    .regex(/^[a-z0-9_-]{1,64}$/, 'must be a technical component name')
    .optional(),
  /** Matches story name or full slug, case-insensitive. */
  search: searchTerm.optional(),
})
export type ContentAuditQuery = z.infer<typeof contentAuditQuerySchema>

/** One row of the dashboard list; the full issue list comes from the detail endpoint. */
export const storyAuditListItemSchema = z.object({
  storyId: z.number().int().positive(),
  name: z.string(),
  fullSlug: z.string(),
  contentType: z.string(),
  status: storyStatusSchema,
  counts: countsSchema,
  /** Distinct rules that fired, for badges in the list. */
  rules: z.array(ruleIdSchema),
})
export type StoryAuditListItem = z.infer<typeof storyAuditListItemSchema>

export const contentAuditSchema = z.object({
  /** Totals over every audited story, before filters. */
  summary: auditSummarySchema,
  scope: z.object({
    /** Stories in the space (folders excluded), as reported by Storyblok. */
    storiesInSpace: z.number().int().nonnegative(),
    /** Stories actually audited; lower than storiesInSpace when truncated. */
    audited: z.number().int().nonnegative(),
    truncated: z.boolean(),
    locales: z.array(z.string()),
  }),
  /** The filtered, paginated list. `meta.total` counts the filtered stories. */
  stories: z.array(storyAuditListItemSchema),
})
export type ContentAudit = z.infer<typeof contentAuditSchema>

export const contentAuditResponseSchema = apiSuccessSchema(contentAuditSchema)

// ---------- GET /api/content-audit/:storyId ----------

export const storyIdParamsSchema = z.object({
  // Plain positive integer, at most 16 digits (Storyblok ids are 53-bit safe).
  storyId: z
    .string()
    .regex(/^[1-9]\d{0,15}$/, 'must be a positive integer')
    .transform(Number),
})

export const storyAuditDetailSchema = z.object({
  storyId: z.number().int().positive(),
  name: z.string(),
  fullSlug: z.string(),
  contentType: z.string(),
  status: storyStatusSchema,
  counts: countsSchema,
  issues: z.array(issueSchema),
  published: z.boolean(),
  unpublishedChanges: z.boolean(),
  updatedAt: z.string(),
})
export type StoryAuditDetail = z.infer<typeof storyAuditDetailSchema>

export const storyAuditDetailResponseSchema = apiSuccessSchema(storyAuditDetailSchema)
