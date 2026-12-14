<script setup lang="ts">
import type { CaseStudyContent } from '@routepilot/content-model'

const { data: caseStudies, error } = await useStoryList<CaseStudyContent>({
  folder: 'case-studies',
  contentType: 'case_study',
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
  fallbackTitle: t('listing.caseStudies.title'),
  fallbackDescription: t('listing.caseStudies.description'),
}))
</script>

<template>
  <ListingPage
    :title="$t('listing.caseStudies.title')"
    :intro="$t('listing.caseStudies.intro')"
    :empty="!caseStudies?.length"
  >
    <StoryCard
      v-for="item in caseStudies"
      :key="item.uuid"
      :title="item.content.title"
      :text="item.content.summary"
      :image="item.content.cover_image"
      :meta="item.content.client_name"
      :href="`/${item.full_slug}`"
    />
  </ListingPage>
</template>
