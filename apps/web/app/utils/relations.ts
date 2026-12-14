import type { ISbStoryData } from '@storyblok/vue'

/** Relations that must be resolved when fetching stories (and by the Bridge in the editor). */
export const RESOLVE_RELATIONS = ['case_study.products', 'article.related_articles']

/**
 * A references field holds UUID strings; after `resolve_relations` the CDA
 * replaces them with full story objects. Unresolved entries (deleted or
 * unpublished stories) stay strings and are dropped here.
 */
export function resolvedStories<T>(value: unknown): ISbStoryData<T>[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (entry): entry is ISbStoryData<T> =>
      typeof entry === 'object' && entry !== null && 'content' in entry && 'full_slug' in entry,
  )
}
