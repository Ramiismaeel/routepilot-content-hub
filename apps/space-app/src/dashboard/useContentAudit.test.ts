import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { ApiClientError } from '../api/client'
import type { fetchContentAudit } from '../api/content'
import { useContentAudit } from './useContentAudit'
import { makeAudit, makeMeta } from '../test-support/fixtures'

type Load = typeof fetchContentAudit

function setup(load: Load, onUnauthenticated = vi.fn()) {
  const scope = effectScope()
  const state = scope.run(() =>
    useContentAudit({ load, onUnauthenticated, searchDebounceMs: 300, slowAfterMs: 1000 }),
  )
  if (!state) throw new Error('effect scope did not run')
  return { state, scope, onUnauthenticated }
}

const ok = () => Promise.resolve({ audit: makeAudit(), meta: makeMeta() })

describe('useContentAudit', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('loads page 1 without filters on start', async () => {
    const load = vi.fn<Load>(ok)
    const { state } = setup(load)
    expect(state.loading.value).toBe(true)
    await vi.runAllTimersAsync()
    expect(load).toHaveBeenCalledWith(
      { search: '', locale: '', status: '' },
      { page: 1, perPage: 25 },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )
    expect(state.audit.value?.summary.totalStories).toBe(3)
    expect(state.loading.value).toBe(false)
  })

  it('debounces search: one request for a burst of keystrokes', async () => {
    const load = vi.fn<Load>(ok)
    const { state } = setup(load)
    await vi.runAllTimersAsync()
    load.mockClear()

    for (const value of ['f', 'fl', 'fle', 'flee', 'fleet']) {
      state.filters.search = value
      await nextTick()
      await vi.advanceTimersByTimeAsync(100)
    }
    expect(load).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(300)
    expect(load).toHaveBeenCalledTimes(1)
    expect(load.mock.calls[0]?.[0].search).toBe('fleet')
  })

  it('does not search again when only surrounding spaces changed', async () => {
    const load = vi.fn<Load>(ok)
    const { state } = setup(load)
    await vi.runAllTimersAsync()
    load.mockClear()
    state.filters.search = '   '
    await nextTick()
    await vi.advanceTimersByTimeAsync(500)
    expect(load).not.toHaveBeenCalled()
  })

  it('applies a select filter at once and goes back to page 1', async () => {
    const load = vi.fn<Load>(ok)
    const { state } = setup(load)
    await vi.runAllTimersAsync()
    state.setPage(3)
    await vi.runAllTimersAsync()
    load.mockClear()

    state.filters.status = 'incomplete'
    await nextTick()
    expect(load).toHaveBeenCalledTimes(1)
    expect(load.mock.calls[0]?.[1]).toEqual({ page: 1, perPage: 25 })
  })

  it('aborts the request in flight, so an old answer never wins', async () => {
    const signals: AbortSignal[] = []
    let resolveFirst: (value: Awaited<ReturnType<Load>>) => void = () => {}
    const load = vi.fn<Load>((_f, _p, options) => {
      if (options?.signal) signals.push(options.signal)
      if (signals.length === 1) return new Promise((resolve) => (resolveFirst = resolve))
      return Promise.resolve({ audit: makeAudit({ stories: [] }), meta: makeMeta({ total: 0 }) })
    })
    const { state } = setup(load)
    state.filters.locale = 'de'
    await nextTick()
    await vi.runAllTimersAsync()
    expect(signals[0]?.aborted).toBe(true)

    resolveFirst({ audit: makeAudit(), meta: makeMeta() })
    await vi.runAllTimersAsync()
    expect(state.audit.value?.stories).toEqual([])
    expect(state.loading.value).toBe(false)
  })

  it('flags a slow first audit', async () => {
    const load = vi.fn<Load>(() => new Promise(() => {}))
    const { state } = setup(load)
    expect(state.slow.value).toBe(false)
    await vi.advanceTimersByTimeAsync(1000)
    expect(state.slow.value).toBe(true)
  })

  it('keeps the last data on an error and reports a 401 to the shell', async () => {
    const load = vi.fn<Load>(ok)
    const { state, onUnauthenticated } = setup(load)
    await vi.runAllTimersAsync()

    load.mockRejectedValueOnce(
      new ApiClientError({ code: 'UNAUTHENTICATED', status: 401, message: 'x' }),
    )
    await state.reload()
    expect(onUnauthenticated).toHaveBeenCalledTimes(1)
    expect(state.error.value).toBeInstanceOf(ApiClientError)
    expect(state.audit.value).not.toBeNull()
  })

  it('aborts and stops timers when the component unmounts', async () => {
    let signal: AbortSignal | undefined
    const load = vi.fn<Load>((_f, _p, options) => {
      signal = options?.signal
      return new Promise(() => {})
    })
    const { scope } = setup(load)
    scope.stop()
    expect(signal?.aborted).toBe(true)
  })
})
