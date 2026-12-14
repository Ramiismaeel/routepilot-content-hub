<script setup lang="ts">
defineProps<{ headline?: string | null; intro?: string | null }>()
</script>
<template>
  <div v-if="headline || intro" class="mx-auto mb-10 max-w-2xl text-center">
    <h2 v-if="headline" class="text-3xl font-bold tracking-tight text-brand-900">{{ headline }}</h2>
    <p v-if="intro" class="mt-4 text-lg text-slate-600">{{ intro }}</p>
  </div>
</template>
