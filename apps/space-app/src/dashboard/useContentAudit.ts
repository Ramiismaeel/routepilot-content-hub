import { onScopeDispose, reactive, ref, shallowRef, watch } from 'vue'
import type { ContentAudit, PaginationMeta } from '@routepilot/shared'
import { ApiClientError, isAbortError } from '../api/client'
import { fetchContentAudit, type AuditFilters } from '../api/content'

export interface UseContentAuditOptions {
  /** Called on a 401, so the app shell can start a new login. */
  onUnauthenticated: () => void
  load?: typeof fetchContentAudit | undefined
  perPage?: number
  /** Wait after the last keystroke before searching. */
  searchDebounceMs?: number
  /** After this long, the UI explains that a first audit is slow. */
  slowAfterMs?: number
}

/**
 * State of the dashboard list: filters, page, data, loading and error.
 *
 * - Every change of filter or page is one request; filtering happens on the
 *   server, which also computes the space-wide summary.
 * - Search is debounced: /api/content-audit is limited to 20 requests per
 *   minute per session, and every keystroke would otherwise spend one.
 * - A new request aborts the one in flight, so a slow old answer can never
 *   overwrite a newer one.
 * - The previous data stays visible while the next page loads (no flicker).
 */
export function useContentAudit(options: UseContentAuditOptions) {
  const load = options.load ?? fetchContentAudit
  const perPage = options.perPage ?? 25
  const debounceMs = options.searchDebounceMs ?? 400
  const slowAfterMs = options.slowAfterMs ?? 4000

  const filters = reactive<AuditFilters>({ search: '', locale: '', status: '' })
  const page = ref(1)
  const audit = shallowRef<ContentAudit | null>(null)
  const meta = shallowRef<PaginationMeta | null>(null)
  const loading = ref(false)
  const slow = ref(false)
  const error = shallowRef<unknown>(null)

  let controller: AbortController | null = null
  let searchTimer: ReturnType<typeof setTimeout> | undefined
  let slowTimer: ReturnType<typeof setTimeout> | undefined
  let sentSearch = ''

  async function fetchPage(): Promise<void> {
    controller?.abort()
    const current = new AbortController()
    controller = current
    clearTimeout(searchTimer)
    clearTimeout(slowTimer)
    loading.value = true
    slow.value = false
    error.value = null
    slowTimer = setTimeout(() => (slow.value = true), slowAfterMs)
    sentSearch = filters.search.trim()

    try {
      const result = await load(
        { ...filters },
        { page: page.value, perPage },
        { signal: current.signal },
      )
      if (current.signal.aborted) return
      audit.value = result.audit
      meta.value = result.meta
    } catch (caught) {
      if (current.signal.aborted || isAbortError(caught)) return
      if (caught instanceof ApiClientError && caught.code === 'UNAUTHENTICATED') {
        options.onUnauthenticated()
      }
      error.value = caught
    } finally {
      if (controller === current) {
        loading.value = false
        slow.value = false
        clearTimeout(slowTimer)
      }
    }
  }

  function setPage(next: number): void {
    page.value = next
    void fetchPage()
  }

  // Select filters apply at once and start again at page 1.
  watch(
    () => [filters.locale, filters.status],
    () => {
      page.value = 1
      void fetchPage()
    },
  )

  watch(
    () => filters.search,
    (value) => {
      clearTimeout(searchTimer)
      if (value.trim() === sentSearch) return
      searchTimer = setTimeout(() => {
        page.value = 1
        void fetchPage()
      }, debounceMs)
    },
  )

  onScopeDispose(() => {
    controller?.abort()
    clearTimeout(searchTimer)
    clearTimeout(slowTimer)
  })

  void fetchPage()

  return { filters, page, audit, meta, loading, slow, error, reload: fetchPage, setPage }
}
