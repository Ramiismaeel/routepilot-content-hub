import type { BlockContent, Issue } from '../types.js'

type StoryRule = (content: BlockContent) => Issue[]

/** Content types whose template renders its own h1 from the title or name field. */
const OWN_H1 = new Set(['product', 'case_study', 'article'])

function heroMessage(contentType: string, nthHero: number, index: number): string | undefined {
  if (OWN_H1.has(contentType))
    return `A ${contentType} already has a page heading; this hero adds a second h1`
  if (nthHero > 0) return 'A second hero adds a second h1 to the page'
  if (index > 0) return 'The hero is not the first block, so the page heading is not at the top'
  return undefined
}

/**
 * One h1 per page, at the top. The schema can't express "hero only as the first
 * block" (a `bloks` whitelist has no position rules), so this is a content rule:
 * the hero renders an h1, a page gets its h1 from its first block, and product,
 * case study and article templates already render one.
 */
const singleH1: StoryRule = (content) => {
  const body = Array.isArray(content.body) ? (content.body as BlockContent[]) : []
  const issues: Issue[] = []
  let nthHero = 0
  body.forEach((block, index) => {
    if (block?.component !== 'hero') return
    const message = heroMessage(content.component, nthHero++, index)
    if (!message) return
    issues.push({
      rule: 'extra-h1',
      severity: 'warning',
      component: 'hero',
      ...(block._uid ? { blockUid: block._uid } : {}),
      path: `body.${index}`,
      message,
    })
  })
  return issues
}

export const storyRules: readonly StoryRule[] = [singleH1]
