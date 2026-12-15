<script setup lang="ts">
import { computed, nextTick, ref, toRef, watch } from 'vue'
import ErrorNotice from '../components/ErrorNotice.vue'
import StatusBadge from '../components/StatusBadge.vue'
import { RULES, formatDate } from './labels'
import { groupIssues } from './overview'
import { useStoryAudit, type UseStoryAuditOptions } from './useStoryAudit'

const props = defineProps<{
  storyId: number
  locales: readonly string[]
  load?: UseStoryAuditOptions['load']
}>()
const emit = defineEmits<{ close: []; unauthenticated: [] }>()

const { detail, loading, error, reload } = useStoryAudit(toRef(props, 'storyId'), {
  onUnauthenticated: () => emit('unauthenticated'),
  load: props.load,
})

const publishing = computed(() => {
  if (!detail.value) return ''
  const state = detail.value.published ? 'Published' : 'Draft only'
  return detail.value.unpublishedChanges ? `${state}, with unpublished changes` : state
})

const groups = computed(() => (detail.value ? groupIssues(detail.value.issues, props.locales) : []))

// Move keyboard focus to the panel when a story opens, so screen reader and
// keyboard users land on what they just asked for.
const heading = ref<HTMLElement | null>(null)
watch(
  () => props.storyId,
  async () => {
    await nextTick()
    heading.value?.focus()
  },
  { immediate: true },
)
</script>

<template>
  <section
    aria-labelledby="detail-title"
    class="rounded-lg border border-slate-200 bg-white p-4"
    @keydown.esc="$emit('close')"
  >
    <div class="flex items-start justify-between gap-3">
      <h2 id="detail-title" ref="heading" tabindex="-1" class="text-base font-semibold">
        {{ detail?.name ?? 'Story details' }}
      </h2>
      <button
        type="button"
        class="rounded-md px-2 py-1 text-sm text-slate-600 ring-1 ring-slate-300 hover:bg-slate-100"
        @click="$emit('close')"
      >
        Close
      </button>
    </div>

    <p v-if="loading" aria-live="polite" class="mt-4 text-sm text-slate-600">
      Auditing the latest version…
    </p>
    <ErrorNotice v-else-if="error" class="mt-4" :error="error" @retry="reload" />

    <template v-else-if="detail">
      <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt class="text-slate-500">Slug</dt>
        <dd class="break-all">{{ detail.fullSlug }}</dd>
        <dt class="text-slate-500">Type</dt>
        <dd class="font-mono">{{ detail.contentType }}</dd>
        <dt class="text-slate-500">Status</dt>
        <dd><StatusBadge :status="detail.status" /></dd>
        <dt class="text-slate-500">Publishing</dt>
        <dd>{{ publishing }}</dd>
        <dt class="text-slate-500">Last saved</dt>
        <dd>{{ formatDate(detail.updatedAt) }}</dd>
      </dl>

      <p v-if="groups.length === 0" class="mt-4 text-sm text-emerald-800">
        No issues. This story passes every check.
      </p>

      <section
        v-for="group in groups"
        :key="group.locale ?? 'all'"
        class="mt-4"
        :aria-label="`Issues: ${group.title}`"
      >
        <h3 class="text-sm font-semibold text-slate-900">
          {{ group.title }}
          <span class="font-normal text-slate-500">({{ group.issues.length }})</span>
        </h3>
        <ul class="mt-2 space-y-2">
          <li
            v-for="(issue, index) in group.issues"
            :key="`${issue.path}-${issue.rule}-${index}`"
            class="rounded-md border-l-4 bg-slate-50 p-2 text-sm"
            :class="issue.severity === 'error' ? 'border-l-red-500' : 'border-l-amber-500'"
          >
            <p class="font-medium">
              <span class="sr-only">{{ issue.severity }}: </span>{{ RULES[issue.rule].label }}
              <span v-if="issue.field" class="font-mono text-xs text-slate-600">
                · {{ issue.field }}</span
              >
            </p>
            <p class="text-xs text-slate-600">
              In <span class="font-mono">{{ issue.component }}</span> at
              <span class="font-mono">{{ issue.path }}</span>
            </p>
            <p class="mt-1 text-xs text-slate-700">{{ RULES[issue.rule].hint }}</p>
          </li>
        </ul>
      </section>
    </template>
  </section>
</template>
