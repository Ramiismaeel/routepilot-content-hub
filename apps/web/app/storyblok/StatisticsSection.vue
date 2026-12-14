<script setup lang="ts">
import type { StatisticsSectionBlok } from '@routepilot/content-model'

defineProps<{ blok: StatisticsSectionBlok }>()
</script>

<template>
  <section v-editable="blok" class="bg-brand-900 py-16 text-white">
    <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <h2 v-if="blok.headline" class="mb-10 text-center text-2xl font-bold">{{ blok.headline }}</h2>
      <dl class="grid grid-cols-2 gap-8 text-center md:grid-cols-3 lg:grid-cols-6">
        <StoryblokComponent
          v-for="stat in blok.stats ?? []"
          :key="stat._uid"
          :blok="asBlok(stat)"
        />
      </dl>
    </div>
  </section>
</template>
