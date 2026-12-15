/**
 * The storage the auth module needs: string values with a time to live.
 * Small on purpose, so a Redis implementation (M9: SET EX, GET, GETDEL, DEL)
 * is a drop-in replacement for the in-memory one.
 */
export interface KeyValueStore {
  get(key: string): Promise<string | null>
  set(key: string, value: string, ttlSeconds: number): Promise<void>
  /** Read and delete in one step. Used for single-use records (OAuth transactions). */
  take(key: string): Promise<string | null>
  delete(key: string): Promise<void>
}

interface Entry {
  value: string
  expiresAt: number
}

/**
 * In-process store for local development and tests.
 *
 * NOT for production on Vercel: serverless instances do not share memory, so
 * a login handled by one instance is unknown to the next, and everything is
 * lost on a cold start. M9 adds the Redis-backed store.
 */
export class MemoryStore implements KeyValueStore {
  readonly #entries = new Map<string, Entry>()
  readonly #now: () => number

  constructor(now: () => number = Date.now) {
    this.#now = now
  }

  async get(key: string): Promise<string | null> {
    const entry = this.#entries.get(key)
    if (!entry) return null
    if (entry.expiresAt <= this.#now()) {
      this.#entries.delete(key)
      return null
    }
    return entry.value
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    this.#sweep()
    this.#entries.set(key, { value, expiresAt: this.#now() + ttlSeconds * 1000 })
  }

  async take(key: string): Promise<string | null> {
    // Single-threaded event loop: nothing can run between get and delete,
    // so this is atomic here. Redis needs GETDEL for the same guarantee.
    const value = await this.get(key)
    this.#entries.delete(key)
    return value
  }

  async delete(key: string): Promise<void> {
    this.#entries.delete(key)
  }

  /** Drops expired entries so abandoned logins do not grow the map forever. */
  #sweep(): void {
    const now = this.#now()
    for (const [key, entry] of this.#entries) {
      if (entry.expiresAt <= now) this.#entries.delete(key)
    }
  }
}
