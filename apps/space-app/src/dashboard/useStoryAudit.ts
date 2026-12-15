import { onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import type { StoryAuditDetail } from '@routepilot/shared'
import { ApiClientError, isAbortError } from '../api/client'
import { fetchStoryAudit } from '../api/content'

export interface UseStoryAuditOptions {
  onUnauthenticated: () => void
  load?: typeof fetchStoryAudit | undefined
}

/**
 * Loads the full validation result of one story whenever the id changes.
 * The detail endpoint always audits fresh content, so it can be newer than
 * the row in the list; the view says when the story was last saved.
 */
export function useStoryAudit(storyId: Ref<number | null>, options: UseStoryAuditOptions) {
  const load = options.load ?? fetchStoryAudit
  const detail = shallowRef<StoryAuditDetail | null>(null)
  const loading = ref(false)
  const error = shallowRef<unknown>(null)
  let controller: AbortController | null = null

  async function fetchDetail(): Promise<void> {
    controller?.abort()
    detail.value = null
    error.value = null
    const id = storyId.value
    if (id === null) {
      loading.value = false
      return
    }
    const current = new AbortController()
    controller = current
    loading.value = true
    try {
      const result = await load(id, { signal: current.signal })
      if (!current.signal.aborted) detail.value = result
    } catch (caught) {
      if (current.signal.aborted || isAbortError(caught)) return
      if (caught instanceof ApiClientError && caught.code === 'UNAUTHENTICATED') {
        options.onUnauthenticated()
      }
      error.value = caught
    } finally {
      if (controller === current) loading.value = false
    }
  }

  watch(storyId, fetchDetail, { immediate: true })
  onScopeDispose(() => controller?.abort())

  return { detail, loading, error, reload: fetchDetail }
}
