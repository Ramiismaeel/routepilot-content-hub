<script setup lang="ts">
import type { StatisticItemBlok } from '@routepilot/content-model'

defineProps<{ blok: StatisticItemBlok }>()
</script>

<template>
  <!-- dt/dd pair inside the parent's <dl>: the label describes the value for screen readers. -->
  <div v-editable="blok" class="flex flex-col-reverse">
    <dt class="mt-2 text-sm text-slate-300">{{ blok.label }}</dt>
    <dd class="text-4xl font-bold text-accent-500">{{ blok.value }}</dd>
  </div>
</template>
