<script setup lang="ts">
/** Shared layout for the products, case studies and articles overview pages. */
defineProps<{ title: string; intro: string; empty: boolean }>()
</script>
<template>
  <div>
    <header class="bg-brand-50">
      <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h1 class="text-4xl font-bold tracking-tight text-brand-900">{{ title }}</h1>
        <p class="mt-4 max-w-2xl text-lg text-slate-600">{{ intro }}</p>
      </div>
    </header>
    <div class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <p v-if="empty" class="text-slate-600">Nothing published here yet.</p>
      <div v-else class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <slot />
      </div>
    </div>
  </div>
</template>
