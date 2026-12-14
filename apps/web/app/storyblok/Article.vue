<script setup lang="ts">
import type { ArticleContent } from '@routepilot/content-model'

const props = defineProps<{ blok: ArticleContent }>()
const related = computed(() => resolvedStories<ArticleContent>(props.blok.related_articles))
const { localeProperties } = useI18n()
const published = computed(() =>
  formatStoryblokDate(props.blok.published_date, localeProperties.value.language),
)
</script>

<template>
  <article v-editable="blok">
    <header class="mx-auto max-w-3xl px-4 pt-16 text-center sm:px-6">
      <p class="text-sm text-slate-500">
        <time v-if="published" :datetime="blok.published_date">{{ published }}</time>
        <span v-if="published && blok.author_name"> · </span>
        <span>{{ blok.author_name }}</span>
      </p>
      <h1 class="mt-3 text-4xl font-bold tracking-tight text-brand-900">{{ blok.title }}</h1>
      <p class="mt-4 text-lg text-slate-600">{{ blok.excerpt }}</p>
    </header>

    <AssetImage
      :asset="blok.cover_image"
      priority
      sizes="sm:100vw lg:1024px"
      class="mx-auto mt-10 w-full max-w-5xl rounded-2xl"
    />

    <div class="prose prose-slate prose-lg mx-auto mt-12 max-w-3xl px-4 sm:px-6">
      <StoryblokRichText v-if="blok.content" :document="blok.content" />
    </div>

    <section v-if="related.length" class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <h2 class="mb-8 text-2xl font-bold text-brand-900">{{ $t('article.related') }}</h2>
      <div class="grid gap-6 md:grid-cols-3">
        <StoryCard
          v-for="item in related"
          :key="item.uuid"
          :title="item.content.title"
          :text="item.content.excerpt"
          :image="item.content.cover_image"
          :href="`/${item.full_slug}`"
        />
      </div>
    </section>
  </article>
</template>
