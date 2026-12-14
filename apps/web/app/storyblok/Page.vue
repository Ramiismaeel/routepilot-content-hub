<script setup lang="ts">
import type { PageContent } from '@routepilot/content-model'

defineProps<{ blok: PageContent }>()
</script>

<template>
  <div v-editable="blok">
    <StoryblokComponent
      v-for="section in blok.body ?? []"
      :key="section._uid"
      :blok="asBlok(section)"
    />
  </div>
</template>
