<script setup lang="ts">
import type { ArticleContent } from '@routepilot/content-model'

// Newest first: sort by the article's own published_date field, not by edit time.
const { data: articles, error } = await useStoryList<ArticleContent>({
  folder: 'articles',
  contentType: 'article',
  sortBy: 'content.published_date:desc',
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
  title: 'Articles | RoutePilot',
  description: 'Insights on route planning, fleet efficiency and European logistics.',
})
</script>

<template>
  <ListingPage
    title="Articles"
    intro="Insights on route planning, fleet efficiency and European logistics."
    :empty="!articles?.length"
  >
    <StoryCard
      v-for="item in articles"
      :key="item.uuid"
      :title="item.content.title"
      :text="item.content.excerpt"
      :image="item.content.cover_image"
      :meta="formatStoryblokDate(item.content.published_date) ?? undefined"
      :href="`/${item.full_slug}`"
    />
  </ListingPage>
</template>
