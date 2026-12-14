<script setup lang="ts">
import type { ImageSectionBlok } from '@routepilot/content-model'

defineProps<{ blok: ImageSectionBlok }>()
</script>

<template>
  <figure
    v-editable="blok"
    class="py-12"
    :class="blok.width === 'full' ? '' : 'mx-auto max-w-5xl px-4 sm:px-6 lg:px-8'"
  >
    <AssetImage
      :asset="blok.image"
      :sizes="blok.width === 'full' ? '100vw' : 'sm:100vw lg:1024px'"
      class="w-full"
      :class="blok.width === 'full' ? '' : 'rounded-2xl'"
    />
    <figcaption v-if="blok.caption" class="mt-3 text-center text-sm text-slate-500">
      {{ blok.caption }}
    </figcaption>
  </figure>
</template>
