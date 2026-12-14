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

const { t, localeProperties } = useI18n()
usePageSeo(() => ({
  content: {},
  fallbackTitle: t('listing.articles.title'),
  fallbackDescription: t('listing.articles.description'),
}))
</script>

<template>
  <ListingPage
    :title="$t('listing.articles.title')"
    :intro="$t('listing.articles.intro')"
    :empty="!articles?.length"
  >
    <StoryCard
      v-for="item in articles"
      :key="item.uuid"
      :title="item.content.title"
      :text="item.content.excerpt"
      :image="item.content.cover_image"
      :meta="
        formatStoryblokDate(item.content.published_date, localeProperties.language) ?? undefined
      "
      :href="`/${item.full_slug}`"
    />
  </ListingPage>
</template>
