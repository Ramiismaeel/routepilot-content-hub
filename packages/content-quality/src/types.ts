/**
 * Public types of the content quality engine.
 *
 * The engine reads story content as the Management API returns it (translations
 * as `field__i18n__<locale>` next to the default value) and knows nothing about
 * HTTP, Storyblok tokens or the dashboard UI.
 */

/** The parts of a field definition the rules need. Matches the Storyblok component schema. */
export interface FieldDefinition {
  name: string
  type: string
  required?: boolean
  translatable?: boolean
}

export interface BlockDefinition {
  name: string
  /** Content types (`is_root`) are stories; the others are nested blocks. */
  isContentType: boolean
  fields: readonly FieldDefinition[]
}

/** Block definitions by technical name (`hero`, `product`, ...). */
export type BlockDefinitions = ReadonlyMap<string, BlockDefinition>

/** Any block object inside story content: `_uid`, `component`, then its field values. */
export type BlockContent = { _uid?: string; component: string } & Record<string, unknown>

/** The story fields the engine reads. A Management API story satisfies it. */
export interface StoryInput {
  id: number
  name: string
  full_slug: string
  content: BlockContent
}

export interface AuditOptions {
  definitions: BlockDefinitions
  /** All locales of the space, including the default. */
  locales: readonly string[]
  /** The space's default language: its values have no `__i18n__` suffix. */
  defaultLocale: string
}

export type Severity = 'error' | 'warning'

export type RuleId =
  | 'missing-required-field'
  | 'missing-image'
  | 'missing-alt-text'
  | 'missing-seo-title'
  | 'missing-meta-description'
  | 'missing-translation'
  | 'empty-translation'
  | 'empty-heading'
  | 'extra-h1'

export interface Issue {
  rule: RuleId
  severity: Severity
  /** Locale the issue applies to; absent when it applies to every locale. */
  locale?: string
  /** Technical name of the block that holds the field, e.g. `hero`. */
  component: string
  /** `_uid` of that block, so a UI can deep-link to it in the Visual Editor. */
  blockUid?: string
  /** Field name without locale suffix, when the issue is about one field. */
  field?: string
  /** Location in the content tree, e.g. `body.0.headline`. */
  path: string
  /** English description for logs and as UI fallback; UIs can translate by `rule`. */
  message: string
}

/**
 * ok:              nothing to do
 * needs-attention: only warnings (the page works, but is not as good as it should be)
 * incomplete:      at least one error (missing required content)
 */
export type StoryStatus = 'ok' | 'needs-attention' | 'incomplete'

export interface StoryAudit {
  storyId: number
  name: string
  fullSlug: string
  contentType: string
  status: StoryStatus
  issues: Issue[]
  counts: Record<Severity, number>
}

export interface AuditSummary {
  totalStories: number
  byStatus: Record<StoryStatus, number>
  /** Issues per rule. */
  byRule: Partial<Record<RuleId, number>>
  /** Stories with at least one issue of the rule ("3 stories lack a meta description"). */
  storiesByRule: Partial<Record<RuleId, number>>
  /** Issues per locale; issues without a locale count for every locale. */
  byLocale: Record<string, number>
}
