<script setup lang="ts">
import type { ProductContent } from '@routepilot/content-model'

// UI strings are English until M3 (i18n) moves them into locale files.
const { data: products, error } = await useStoryList<ProductContent>({
  folder: 'products',
  contentType: 'product',
})
// Fail loudly (502) instead of rendering and caching an empty list.
if (error.value) {
  throw createError({
    statusCode: error.value.statusCode,
    statusMessage: error.value.statusMessage,
    fatal: true,
  })
}

useSeoMeta({
  title: 'Products | RoutePilot',
  description: 'Route optimisation, fleet management, warehouse and analytics software.',
})
</script>

<template>
  <ListingPage
    title="Products"
    intro="Software that plans, tracks and improves every route across Europe."
    :empty="!products?.length"
  >
    <StoryCard
      v-for="product in products"
      :key="product.uuid"
      :title="product.content.name"
      :text="product.content.summary"
      :image="product.content.image"
      :href="`/${product.full_slug}`"
    />
  </ListingPage>
</template>
