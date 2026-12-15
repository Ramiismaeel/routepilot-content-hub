/**
 * The storage the auth module needs: string values with a time to live, plus
 * the two operations a lock needs. Small on purpose: every method maps to one
 * Redis command (or one short Lua script), so the Redis store and the
 * in-memory store behave the same and share one contract test.
 */
export interface KeyValueStore {
  /** Which implementation this is; reported by GET /api/health/ready. */
  readonly kind: 'memory' | 'redis'
  get(key: string): Promise<string | null>
  set(key: string, value: string, ttlSeconds: number): Promise<void>
  /** Read and delete in one step. Used for single-use records (OAuth transactions). */
  take(key: string): Promise<string | null>
  delete(key: string): Promise<void>
  /**
   * Set only if the key does not exist yet; true when this call set it.
   * Redis: SET key value NX EX ttl. Used as a lock (token refresh).
   */
  setIfAbsent(key: string, value: string, ttlSeconds: number): Promise<boolean>
  /**
   * Delete only while the key still holds `value`. Releases a lock without
   * deleting one that expired and was taken by another instance meanwhile.
   */
  deleteIfValue(key: string, value: string): Promise<void>
  /** One round trip to the backing service (readiness check). */
  ping(): Promise<void>
  /** Releases connections; the app calls it on shutdown. */
  close(): Promise<void>
}

interface Entry {
  value: string
  expiresAt: number
}

/**
 * In-process store for local development and tests.
 *
 * NOT for deployed environments: serverless instances do not share memory, so
 * a login handled by one instance is unknown to the next, and everything is
 * lost on a cold start. The env schema refuses to start in production without
 * REDIS_URL, so this store cannot be used there by accident.
 */
export class MemoryStore implements KeyValueStore {
  readonly kind = 'memory'
  readonly #entries = new Map<string, Entry>()
  readonly #now: () => number

  constructor(now: () => number = Date.now) {
    this.#now = now
  }

  // Every method does its whole read-modify-write synchronously (no await
  // inside): an await between "check" and "write" would let a concurrent call
  // interleave, and setIfAbsent / take would stop being atomic.

  async get(key: string): Promise<string | null> {
    return this.#read(key)
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    this.#write(key, value, ttlSeconds)
  }

  async take(key: string): Promise<string | null> {
    const value = this.#read(key)
    this.#entries.delete(key)
    return value
  }

  async delete(key: string): Promise<void> {
    this.#entries.delete(key)
  }

  async setIfAbsent(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    if (this.#read(key) !== null) return false
    this.#write(key, value, ttlSeconds)
    return true
  }

  async deleteIfValue(key: string, value: string): Promise<void> {
    if (this.#read(key) === value) this.#entries.delete(key)
  }

  async ping(): Promise<void> {}

  async close(): Promise<void> {
    this.#entries.clear()
  }

  #read(key: string): string | null {
    const entry = this.#entries.get(key)
    if (!entry) return null
    if (entry.expiresAt <= this.#now()) {
      this.#entries.delete(key)
      return null
    }
    return entry.value
  }

  #write(key: string, value: string, ttlSeconds: number): void {
    this.#sweep()
    this.#entries.set(key, { value, expiresAt: this.#now() + ttlSeconds * 1000 })
  }

  /** Drops expired entries so abandoned logins do not grow the map forever. */
  #sweep(): void {
    const now = this.#now()
    for (const [key, entry] of this.#entries) {
      if (entry.expiresAt <= now) this.#entries.delete(key)
    }
  }
}
