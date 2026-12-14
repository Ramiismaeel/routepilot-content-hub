<script setup lang="ts">
import type { ProductContent } from '@routepilot/content-model'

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

const { t } = useI18n()
usePageSeo(() => ({
  content: {},
  fallbackTitle: t('listing.products.title'),
  fallbackDescription: t('listing.products.description'),
}))
</script>

<template>
  <ListingPage
    :title="$t('listing.products.title')"
    :intro="$t('listing.products.intro')"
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
