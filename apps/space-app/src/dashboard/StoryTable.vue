<script setup lang="ts">
import type { StoryAuditListItem } from '@routepilot/shared'
import StatusBadge from '../components/StatusBadge.vue'
import { RULES } from './labels'

defineProps<{ stories: readonly StoryAuditListItem[]; selectedId: number | null }>()
defineEmits<{ select: [storyId: number] }>()
</script>

<template>
  <div class="overflow-x-auto rounded-lg border border-slate-200 bg-white">
    <table class="w-full text-left text-sm">
      <caption class="sr-only">
        Stories with their audit status, most severe first
      </caption>
      <thead class="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
        <tr>
          <th scope="col" class="px-4 py-2 font-medium">Story</th>
          <th scope="col" class="px-4 py-2 font-medium">Status</th>
          <th scope="col" class="px-4 py-2 text-right font-medium">Errors</th>
          <th scope="col" class="px-4 py-2 text-right font-medium">Warnings</th>
          <th scope="col" class="px-4 py-2 font-medium">Issues</th>
        </tr>
      </thead>
      <tbody class="divide-y divide-slate-100">
        <tr
          v-for="story in stories"
          :key="story.storyId"
          :class="story.storyId === selectedId ? 'bg-brand-50' : 'hover:bg-slate-50'"
        >
          <th scope="row" class="px-4 py-2 font-normal">
            <button
              type="button"
              class="text-left font-medium text-brand-700 hover:underline"
              :aria-pressed="story.storyId === selectedId"
              @click="$emit('select', story.storyId)"
            >
              {{ story.name }}
            </button>
            <div class="text-xs text-slate-500">
              {{ story.fullSlug }} · <span class="font-mono">{{ story.contentType }}</span>
            </div>
          </th>
          <td class="px-4 py-2"><StatusBadge :status="story.status" /></td>
          <td class="px-4 py-2 text-right tabular-nums">{{ story.counts.error }}</td>
          <td class="px-4 py-2 text-right tabular-nums">{{ story.counts.warning }}</td>
          <td class="px-4 py-2">
            <ul class="flex flex-wrap gap-1">
              <li
                v-for="rule in story.rules"
                :key="rule"
                class="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700"
              >
                {{ RULES[rule].label }}
              </li>
            </ul>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
