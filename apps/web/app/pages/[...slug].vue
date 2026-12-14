<script setup lang="ts">
import type { StoryContent } from '~/utils/blok'

/**
 * Renders any Storyblok story by its full slug: home, contact, products/x,
 * case-studies/x, articles/x. The story's content type picks the component
 * (page -> Page.vue, product -> Product.vue, ...).
 */
const route = useRoute()
const { isPreview } = useRuntimeConfig().public
const slug = storySlugFromParams(route.params.slug)

// /home would duplicate / on the live site. The Visual Editor may still open /home in preview.
if (slug === 'home' && route.path !== '/' && !isPreview) {
  await navigateTo('/', { redirectCode: 301 })
}

if (!isRoutableSlug(slug, isPreview)) {
  throw createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true })
}

const { data: story, error } = await useStory<StoryContent>(slug, {
  resolveRelations: RESOLVE_RELATIONS,
})

if (error.value || !story.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: error.value?.statusMessage ?? 'Page not found',
    fatal: true,
  })
}

useStorySeo(() =>
  story.value ? seoFieldsFromContent(story.value.content, story.value.name) : undefined,
)
</script>
<template>
  <StoryblokComponent v-if="story" :blok="asBlok(story.content)" />
</template>
