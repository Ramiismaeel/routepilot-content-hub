import type { StoryAudit } from '@routepilot/content-quality'

/**
 * Audit results per story VERSION: the key contains `updated_at`, which
 * Storyblok changes on every save. A cached entry can therefore never be
 * stale; an edited story simply gets a new key and the old one ages out.
 *
 * Why this matters: the Management API list endpoint returns no content, so
 * auditing a space costs one request per story at 3 requests per second on
 * the Starter plan. With the cache, only stories changed since the last
 * audit are fetched again.
 *
 * Access control: the cache is shared by all users of a space, but the
 * service only reads entries for story ids that the CURRENT user's own list
 * request returned. A user never gets a result for a story their Storyblok
 * role cannot list.
 *
 * In memory and bounded (least recently used entries are dropped). On
 * serverless each instance has its own; Redis is the production upgrade (M9).
 */
export class AuditCache {
  readonly #entries = new Map<string, StoryAudit>()
  readonly #maxEntries: number

  constructor(maxEntries = 5_000) {
    this.#maxEntries = maxEntries
  }

  get(spaceId: number, storyId: number, updatedAt: string): StoryAudit | undefined {
    const key = cacheKey(spaceId, storyId, updatedAt)
    const audit = this.#entries.get(key)
    if (audit) {
      // Map keeps insertion order: re-inserting marks the entry as recently used.
      this.#entries.delete(key)
      this.#entries.set(key, audit)
    }
    return audit
  }

  set(spaceId: number, storyId: number, updatedAt: string, audit: StoryAudit): void {
    const key = cacheKey(spaceId, storyId, updatedAt)
    this.#entries.delete(key)
    this.#entries.set(key, audit)
    while (this.#entries.size > this.#maxEntries) {
      const oldest = this.#entries.keys().next().value
      if (oldest === undefined) break
      this.#entries.delete(oldest)
    }
  }

  get size(): number {
    return this.#entries.size
  }
}

function cacheKey(spaceId: number, storyId: number, updatedAt: string): string {
  return `${spaceId}:${storyId}:${updatedAt}`
}
