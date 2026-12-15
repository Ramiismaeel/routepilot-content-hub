<script setup lang="ts">
import { computed } from 'vue'
import type { PaginationMeta } from '@routepilot/shared'

const props = defineProps<{ meta: PaginationMeta; disabled?: boolean }>()
defineEmits<{ change: [page: number] }>()

const lastPage = computed(() => Math.max(1, Math.ceil(props.meta.total / props.meta.perPage)))
const from = computed(() =>
  props.meta.total === 0 ? 0 : (props.meta.page - 1) * props.meta.perPage + 1,
)
const to = computed(() => Math.min(props.meta.page * props.meta.perPage, props.meta.total))
</script>

<template>
  <nav aria-label="Pagination" class="flex items-center justify-between gap-4 text-sm">
    <p class="text-slate-600">
      <span class="tabular-nums">{{ from }}–{{ to }}</span> of
      <span class="tabular-nums">{{ meta.total }}</span> stories
    </p>
    <div class="flex gap-2">
      <button
        type="button"
        class="rounded-md px-3 py-1.5 ring-1 ring-slate-300 hover:bg-slate-100 disabled:opacity-40"
        :disabled="disabled || meta.page <= 1"
        @click="$emit('change', meta.page - 1)"
      >
        Previous
      </button>
      <button
        type="button"
        class="rounded-md px-3 py-1.5 ring-1 ring-slate-300 hover:bg-slate-100 disabled:opacity-40"
        :disabled="disabled || meta.page >= lastPage"
        @click="$emit('change', meta.page + 1)"
      >
        Next
      </button>
    </div>
  </nav>
</template>
