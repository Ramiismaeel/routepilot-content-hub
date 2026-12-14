<script setup lang="ts">
import type { AssetFieldValue } from '@routepilot/content-model'

/**
 * Renders a Storyblok asset through Nuxt Image's Storyblok provider, which asks
 * the Storyblok image service for resized, WebP/AVIF versions.
 * `priority` is for the largest above-the-fold image (LCP): eager + high fetch priority.
 * An empty alt marks the image as decorative; missing alt texts are reported by the
 * quality dashboard rather than invented here.
 */
const props = withDefaults(
  defineProps<{
    asset?: AssetFieldValue | null
    sizes?: string
    width?: number
    height?: number
    priority?: boolean
  }>(),
  { asset: null, sizes: '100vw', width: undefined, height: undefined, priority: false },
)

const src = computed(() => (props.asset?.filename ? props.asset.filename : null))
</script>
<template>
  <NuxtImg
    v-if="src"
    :src="src"
    :alt="asset?.alt ?? ''"
    :sizes="sizes"
    :width="width"
    :height="height"
    :loading="priority ? 'eager' : 'lazy'"
    :fetchpriority="priority ? 'high' : 'auto'"
    format="webp"
  />
</template>
