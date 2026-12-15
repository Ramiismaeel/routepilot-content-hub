import { describe, expect, it } from 'vitest'
import { mapWithConcurrency } from '../src/lib/concurrency.js'

describe('mapWithConcurrency', () => {
  it('keeps order and never exceeds the limit', async () => {
    let running = 0
    let peak = 0
    const result = await mapWithConcurrency([30, 10, 20, 5, 15], 2, async (ms, i) => {
      running++
      peak = Math.max(peak, running)
      await new Promise((r) => setTimeout(r, ms))
      running--
      return i
    })
    expect(result).toEqual([0, 1, 2, 3, 4])
    expect(peak).toBe(2)
  })

  it('starts no new work after a failure', async () => {
    const started: number[] = []
    await expect(
      mapWithConcurrency([1, 2, 3, 4, 5], 1, async (n) => {
        started.push(n)
        if (n === 2) throw new Error('boom')
        return n
      }),
    ).rejects.toThrow('boom')
    expect(started).toEqual([1, 2])
  })

  it('handles an empty list', async () => {
    expect(await mapWithConcurrency([], 3, async (x) => x)).toEqual([])
  })
})
