<script setup lang="ts">
import type { FeatureGridBlok } from '@routepilot/content-model'

const props = defineProps<{ blok: FeatureGridBlok }>()

// Full class names so Tailwind's scanner finds them (no string concatenation).
const columnClasses: Record<string, string> = {
  '2': 'md:grid-cols-2',
  '3': 'md:grid-cols-3',
  '4': 'md:grid-cols-2 lg:grid-cols-4',
}
const columns = computed(() => columnClasses[props.blok.columns || '3'] ?? 'md:grid-cols-3')
</script>

<template>
  <section v-editable="blok" class="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
    <SectionHeading :headline="blok.headline" :intro="blok.intro" />
    <div class="grid gap-8" :class="columns">
      <StoryblokComponent v-for="item in blok.items ?? []" :key="item._uid" :blok="asBlok(item)" />
    </div>
  </section>
</template>
