<script setup lang="ts">
import { computed, ref } from 'vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import PaginationBar from '../components/PaginationBar.vue'
import AuditFilters from './AuditFilters.vue'
import OverviewPanel from './OverviewPanel.vue'
import StoryDetail from './StoryDetail.vue'
import StoryTable from './StoryTable.vue'
import { useContentAudit, type UseContentAuditOptions } from './useContentAudit'
import type { UseStoryAuditOptions } from './useStoryAudit'

/**
 * Container: owns the data and wires the presentational pieces together.
 * Read-only by design (M8): nothing here writes to Storyblok.
 */
const props = defineProps<{
  /** Test seams; default to the real API calls. */
  loadAudit?: UseContentAuditOptions['load']
  loadStory?: UseStoryAuditOptions['load']
}>()
const emit = defineEmits<{ unauthenticated: [] }>()

const { filters, audit, meta, loading, slow, error, reload, setPage } = useContentAudit({
  onUnauthenticated: () => emit('unauthenticated'),
  load: props.loadAudit,
})

const selectedId = ref<number | null>(null)
const locales = computed(() => audit.value?.scope.locales ?? [])
const hasFilters = computed(() =>
  Boolean(filters.search.trim() || filters.locale || filters.status),
)

function resetFilters() {
  filters.search = ''
  filters.locale = ''
  filters.status = ''
}
</script>

<template>
  <div class="space-y-6">
    <div v-if="!audit && loading" aria-live="polite" class="rounded-lg bg-white p-6 text-sm">
      <p class="font-medium">Auditing the space…</p>
      <p v-if="slow" class="mt-1 text-slate-600">
        The first audit reads every story once from the Management API (about three per second).
        Later loads reuse the results of unchanged stories.
      </p>
    </div>

    <ErrorNotice v-else-if="!audit && error" :error="error" @retry="reload" />

    <template v-else-if="audit && meta">
      <OverviewPanel :audit="audit" />

      <section aria-labelledby="stories-title" class="space-y-3">
        <div class="flex items-baseline justify-between gap-3">
          <h2 id="stories-title" class="text-lg font-semibold">Stories</h2>
          <p aria-live="polite" class="text-sm text-slate-500">
            <template v-if="loading">Updating…</template>
          </p>
        </div>

        <AuditFilters
          v-model:search="filters.search"
          v-model:locale="filters.locale"
          v-model:status="filters.status"
          :locales="locales"
        />

        <ErrorNotice v-if="error" :error="error" @retry="reload" />

        <div
          class="grid items-start gap-4"
          :class="selectedId !== null && 'xl:grid-cols-[3fr_2fr]'"
        >
          <div class="space-y-3" :class="loading && 'opacity-60 transition-opacity'">
            <div
              v-if="audit.stories.length === 0"
              class="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600"
            >
              <p>No stories match these filters.</p>
              <button
                v-if="hasFilters"
                type="button"
                class="mt-2 font-medium text-brand-700 hover:underline"
                @click="resetFilters"
              >
                Clear filters
              </button>
            </div>
            <StoryTable
              v-else
              :stories="audit.stories"
              :selected-id="selectedId"
              @select="selectedId = $event"
            />
            <PaginationBar :meta="meta" :disabled="loading" @change="setPage" />
          </div>

          <StoryDetail
            v-if="selectedId !== null"
            :story-id="selectedId"
            :locales="locales"
            :load="loadStory"
            class="xl:sticky xl:top-4"
            @close="selectedId = null"
            @unauthenticated="emit('unauthenticated')"
          />
        </div>
      </section>
    </template>
  </div>
</template>
