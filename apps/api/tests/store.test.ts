import { describe, expect, it } from 'vitest'
import { MemoryStore } from '../src/session/store.js'

describe('MemoryStore', () => {
  it('expires values after their TTL', async () => {
    let now = 0
    const store = new MemoryStore(() => now)
    await store.set('k', 'v', 10)
    now = 9_999
    expect(await store.get('k')).toBe('v')
    now = 10_000
    expect(await store.get('k')).toBeNull()
  })

  it('take() returns a value once', async () => {
    const store = new MemoryStore()
    await store.set('k', 'v', 60)
    expect(await store.take('k')).toBe('v')
    expect(await store.take('k')).toBeNull()
  })
})
