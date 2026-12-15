<script setup lang="ts">
import type { StoryStatusDto } from '@routepilot/shared'
import { STATUSES } from '../dashboard/labels'

defineProps<{ status: StoryStatusDto }>()

const tone: Record<StoryStatusDto, string> = {
  incomplete: 'bg-red-50 text-red-800 ring-red-200',
  'needs-attention': 'bg-amber-50 text-amber-900 ring-amber-200',
  ok: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
}
</script>

<template>
  <span
    class="inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset"
    :class="tone[status]"
    :title="STATUSES[status].description"
  >
    {{ STATUSES[status].label }}
  </span>
</template>
