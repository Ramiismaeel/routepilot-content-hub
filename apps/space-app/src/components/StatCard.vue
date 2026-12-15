<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    value: number
    hint?: string
    tone?: 'neutral' | 'red' | 'amber' | 'green'
  }>(),
  { hint: '', tone: 'neutral' },
)

const accent = {
  neutral: 'border-l-slate-400',
  red: 'border-l-red-500',
  amber: 'border-l-amber-500',
  green: 'border-l-emerald-500',
}
</script>

<template>
  <div class="rounded-lg border border-l-4 border-slate-200 bg-white p-4" :class="accent[tone]">
    <dt class="text-sm text-slate-600">{{ label }}</dt>
    <dd class="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{{ value }}</dd>
    <dd v-if="hint" class="mt-1 text-xs text-slate-500">{{ hint }}</dd>
  </div>
</template>
