<script setup lang="ts">
import type { RichTextSectionBlok } from '@routepilot/content-model'

defineProps<{ blok: RichTextSectionBlok }>()
</script>

<template>
  <section v-editable="blok" class="mx-auto max-w-3xl px-4 py-16 sm:px-6">
    <h2 v-if="blok.headline" class="mb-6 text-3xl font-bold tracking-tight text-brand-900">
      {{ blok.headline }}
    </h2>
    <!-- StoryblokRichText renders Vue elements, not an HTML string, so there is no v-html/XSS surface. -->
    <div class="prose prose-slate max-w-none">
      <StoryblokRichText v-if="blok.content" :document="blok.content" />
    </div>
  </section>
</template>
