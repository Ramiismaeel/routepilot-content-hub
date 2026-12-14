<script setup lang="ts">
import type { StoryContent } from '~/utils/blok'

/**
 * Renders any Storyblok story by its full slug: home, contact, products/x,
 * case-studies/x, articles/x. The story's content type picks the component
 * (page -> Page.vue, product -> Product.vue, ...).
 */
const route = useRoute()
const localePath = useLocalePath()
const { isPreview } = useRuntimeConfig().public
// With i18n routing the locale prefix is not part of the param: /de/products/x -> products/x.
const slug = storySlugFromParams(route.params.slug)

// /home and /de/home would duplicate / and /de on the live site.
// The Visual Editor may still open them in preview.
if (slug === 'home' && route.path !== localePath('/') && !isPreview) {
  await navigateTo(localePath('/'), { redirectCode: 301 })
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

usePageSeo(() =>
  story.value ? seoFieldsFromContent(story.value.content, story.value.name) : undefined,
)
</script>
<template>
  <StoryblokComponent v-if="story" :blok="asBlok(story.content)" />
</template>
