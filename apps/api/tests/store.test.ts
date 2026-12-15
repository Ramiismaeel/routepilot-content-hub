/**
 * One contract, two implementations: the in-memory store used locally and in
 * most tests, and the Redis store used in every deployed environment.
 *
 * The Redis half needs a real Redis and runs when TEST_REDIS_URL is set
 * (CI starts a Redis service container; locally: docker run -p 6379:6379 redis:7
 * and TEST_REDIS_URL=redis://127.0.0.1:6379). It is skipped otherwise.
 */
import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { RedisStore } from '../src/session/redis-store.js'
import { MemoryStore, type KeyValueStore } from '../src/session/store.js'

interface Harness {
  store: KeyValueStore
  /** Moves time forward: a fake clock for memory, real waiting for Redis. */
  advance(ms: number): Promise<void>
}

const TEST_REDIS_URL = process.env.TEST_REDIS_URL
const opened: KeyValueStore[] = []

function memoryHarness(): Harness {
  let now = 0
  return {
    store: new MemoryStore(() => now),
    advance: async (ms) => {
      now += ms
    },
  }
}

function redisHarness(): Harness {
  // A fresh prefix per test: tests never see each other's keys.
  const store = new RedisStore({
    url: TEST_REDIS_URL ?? '',
    keyPrefix: `test:${randomUUID()}:`,
    onError: () => {},
  })
  opened.push(store)
  return { store, advance: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }
}

afterAll(async () => {
  await Promise.all(opened.map((store) => store.close()))
})

const implementations: [string, () => Harness, boolean][] = [
  ['MemoryStore', memoryHarness, true],
  ['RedisStore', redisHarness, Boolean(TEST_REDIS_URL)],
]

describe.each(implementations)('%s (KeyValueStore contract)', (_name, harness, enabled) => {
  describe.runIf(enabled)('', () => {
    it('expires values after their TTL', async () => {
      const { store, advance } = harness()
      await store.set('k', 'v', 1)
      expect(await store.get('k')).toBe('v')
      await advance(1_100)
      expect(await store.get('k')).toBeNull()
    })

    it('take() returns a value once, also to concurrent callers', async () => {
      const { store } = harness()
      await store.set('k', 'v', 60)
      const results = await Promise.all([store.take('k'), store.take('k'), store.take('k')])
      expect(results.filter((value) => value === 'v')).toHaveLength(1)
      expect(await store.get('k')).toBeNull()
    })

    it('setIfAbsent() lets exactly one of several concurrent callers win', async () => {
      const { store } = harness()
      const results = await Promise.all(
        ['a', 'b', 'c', 'd'].map((owner) => store.setIfAbsent('lock', owner, 10)),
      )
      expect(results.filter(Boolean)).toHaveLength(1)
    })

    it('setIfAbsent() succeeds again once the previous value expired', async () => {
      const { store, advance } = harness()
      expect(await store.setIfAbsent('lock', 'a', 1)).toBe(true)
      expect(await store.setIfAbsent('lock', 'b', 1)).toBe(false)
      await advance(1_100)
      expect(await store.setIfAbsent('lock', 'b', 1)).toBe(true)
    })

    it('deleteIfValue() only deletes the caller’s own value', async () => {
      const { store } = harness()
      await store.set('lock', 'owner-b', 10)
      await store.deleteIfValue('lock', 'owner-a')
      expect(await store.get('lock')).toBe('owner-b')
      await store.deleteIfValue('lock', 'owner-b')
      expect(await store.get('lock')).toBeNull()
    })

    it('delete() removes a value and ping() answers', async () => {
      const { store } = harness()
      await store.set('k', 'v', 60)
      await store.delete('k')
      expect(await store.get('k')).toBeNull()
      await expect(store.ping()).resolves.toBeUndefined()
    })
  })
})

describe.runIf(Boolean(TEST_REDIS_URL))('RedisStore specifics', () => {
  it('keeps environments apart by key prefix', async () => {
    const preview = new RedisStore({
      url: TEST_REDIS_URL ?? '',
      keyPrefix: `test:${randomUUID()}:preview:`,
      onError: () => {},
    })
    const production = new RedisStore({
      url: TEST_REDIS_URL ?? '',
      keyPrefix: `test:${randomUUID()}:production:`,
      onError: () => {},
    })
    opened.push(preview, production)
    await preview.set('session:x', 'preview-value', 60)
    expect(await production.get('session:x')).toBeNull()
  })
})

describe('RedisStore when Redis is unreachable', () => {
  it('answers SERVICE_UNAVAILABLE quickly and never reveals the URL', async () => {
    const errors: unknown[] = []
    // Port 1 on loopback: connection refused, no network needed.
    const store = new RedisStore({
      url: 'redis://:fake-password@127.0.0.1:1',
      keyPrefix: 'test:',
      onError: (error) => errors.push(error),
    })
    opened.push(store)
    const started = Date.now()

    const failure = await store.get('k').catch((error: unknown) => error)

    expect(failure).toMatchObject({ code: 'SERVICE_UNAVAILABLE', statusCode: 503 })
    expect(String((failure as Error).message)).not.toContain('fake-password')
    expect(Date.now() - started).toBeLessThan(3_000)
    expect(errors.length).toBeGreaterThan(0)
    // The next request tries again instead of reusing the failed attempt.
    await expect(store.get('k')).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' })
  })
})
