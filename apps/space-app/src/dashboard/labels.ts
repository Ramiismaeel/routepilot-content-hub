import type { RuleIdDto, StoryStatusDto } from '@routepilot/shared'

/**
 * Editor-facing wording for the engine's rule ids and statuses. The API sends
 * ids, not sentences, so the dashboard owns its own wording (and could be
 * translated later) while the engine stays UI-agnostic.
 */

export type RuleCategory = 'seo' | 'translation' | 'completeness'

export interface RuleInfo {
  label: string
  category: RuleCategory
  /** What the editor should do about it. */
  hint: string
}

export const RULES: Record<RuleIdDto, RuleInfo> = {
  'missing-seo-title': {
    label: 'Missing SEO title',
    category: 'seo',
    hint: 'Fill "SEO title" in the SEO tab.',
  },
  'missing-meta-description': {
    label: 'Missing meta description',
    category: 'seo',
    hint: 'Fill "Meta description" in the SEO tab.',
  },
  'missing-translation': {
    label: 'Not translated',
    category: 'translation',
    hint: 'The field shows the default language. Switch the language and translate it.',
  },
  'empty-translation': {
    label: 'Empty translation',
    category: 'translation',
    hint: 'Translation is switched on but empty, so visitors see nothing. Fill it or switch it off.',
  },
  'missing-required-field': {
    label: 'Required field empty',
    category: 'completeness',
    hint: 'Storyblok only enforces this on publish, and it can be skipped.',
  },
  'empty-heading': {
    label: 'Empty heading',
    category: 'completeness',
    hint: 'Add a headline or remove the block.',
  },
  'missing-image': {
    label: 'Missing image',
    category: 'completeness',
    hint: 'Choose an image from the asset library.',
  },
  'missing-alt-text': {
    label: 'Missing alt text',
    category: 'completeness',
    hint: 'Describe the image for screen readers in the asset\'s "Alt" field.',
  },
  'extra-h1': {
    label: 'More than one h1',
    category: 'completeness',
    hint: 'Only the first Hero of a page renders the main heading. Use another block.',
  },
}

export const CATEGORIES: readonly { id: RuleCategory; title: string }[] = [
  { id: 'seo', title: 'SEO metadata' },
  { id: 'translation', title: 'Translations' },
  { id: 'completeness', title: 'Incomplete content' },
]

export function rulesOf(category: RuleCategory): RuleIdDto[] {
  return (Object.keys(RULES) as RuleIdDto[]).filter((rule) => RULES[rule].category === category)
}

export const STATUSES: Record<StoryStatusDto, { label: string; description: string }> = {
  incomplete: { label: 'Incomplete', description: 'At least one error: content is missing.' },
  'needs-attention': {
    label: 'Needs attention',
    description: 'Only warnings: the page works but could be better.',
  },
  ok: { label: 'OK', description: 'No issues found.' },
}

/** Most severe first, the order the API sorts the list in. */
export const STATUS_ORDER: readonly StoryStatusDto[] = ['incomplete', 'needs-attention', 'ok']

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' })

/** "de" -> "German (de)"; unknown codes stay as they are. */
export function localeLabel(code: string): string {
  try {
    const name = languageNames.of(code)
    return name && name !== code ? `${name} (${code})` : code
  } catch {
    return code
  }
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

export function formatDate(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : dateFormat.format(date)
}
