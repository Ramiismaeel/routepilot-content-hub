import { fieldRules } from './rules/field-rules.js'
import { storyRules } from './rules/story-rules.js'
import type {
  AuditOptions,
  BlockContent,
  Issue,
  StoryAudit,
  StoryInput,
  StoryStatus,
} from './types.js'

function isBlock(value: unknown): value is BlockContent {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as BlockContent).component === 'string'
  )
}

/**
 * Walks the content tree depth first. Every block is checked against its own
 * definition; nested `bloks` fields are followed. Blocks without a definition
 * (deleted or renamed components) are skipped rather than guessed at.
 */
function auditBlock(
  block: BlockContent,
  path: string,
  isRoot: boolean,
  options: AuditOptions,
): Issue[] {
  const definition = options.definitions.get(block.component)
  if (!definition) return []
  const issues: Issue[] = []
  for (const field of definition.fields) {
    const fieldPath = path ? `${path}.${field.name}` : field.name
    for (const rule of fieldRules)
      issues.push(...rule({ block, field, path: fieldPath, isRoot, options }))
    if (field.type === 'bloks' && Array.isArray(block[field.name])) {
      ;(block[field.name] as unknown[]).forEach((child, index) => {
        if (isBlock(child))
          issues.push(...auditBlock(child, `${fieldPath}.${index}`, false, options))
      })
    }
  }
  return issues
}

export function statusOf(issues: readonly Issue[]): StoryStatus {
  if (issues.some((i) => i.severity === 'error')) return 'incomplete'
  return issues.length > 0 ? 'needs-attention' : 'ok'
}

export function auditStory(story: StoryInput, options: AuditOptions): StoryAudit {
  const issues = [
    ...auditBlock(story.content, '', true, options),
    ...storyRules.flatMap((rule) => rule(story.content)),
  ]
  return {
    storyId: story.id,
    name: story.name,
    fullSlug: story.full_slug,
    contentType: story.content.component,
    status: statusOf(issues),
    issues,
    counts: {
      error: issues.filter((i) => i.severity === 'error').length,
      warning: issues.filter((i) => i.severity === 'warning').length,
    },
  }
}
