<script setup lang="ts">
import type { CaseStudyContent, ProductContent } from '@routepilot/content-model'

const props = defineProps<{ blok: CaseStudyContent }>()
const products = computed(() => resolvedStories<ProductContent>(props.blok.products))
const { t, te } = useI18n()
// Country option values from the schema (de, fr, uk) map to translated names.
const country = computed(() => {
  const key = `caseStudy.countries.${props.blok.country}`
  return te(key) ? t(key) : props.blok.country
})
</script>

<template>
  <article v-editable="blok">
    <header class="relative bg-brand-900 text-white">
      <AssetImage
        :asset="blok.cover_image"
        priority
        class="absolute inset-0 h-full w-full object-cover opacity-25"
      />
      <div class="relative mx-auto max-w-4xl px-4 py-24 text-center sm:px-6">
        <AssetImage
          :asset="blok.client_logo"
          :height="48"
          sizes="200px"
          class="mx-auto mb-6 h-12 w-auto"
        />
        <p class="text-sm font-semibold uppercase tracking-wide text-accent-500">
          {{ blok.client_name }} · {{ country }}
        </p>
        <h1 class="mt-3 text-4xl font-bold tracking-tight">{{ blok.title }}</h1>
        <p class="mx-auto mt-6 max-w-2xl text-lg text-slate-200">{{ blok.summary }}</p>
      </div>
    </header>

    <StoryblokComponent
      v-for="section in blok.body ?? []"
      :key="section._uid"
      :blok="asBlok(section)"
    />

    <section v-if="products.length" class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <h2 class="mb-8 text-2xl font-bold text-brand-900">{{ $t('caseStudy.productsUsed') }}</h2>
      <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <StoryCard
          v-for="product in products"
          :key="product.uuid"
          :title="product.content.name"
          :text="product.content.summary"
          :image="product.content.image"
          :href="`/${product.full_slug}`"
        />
      </div>
    </section>
  </article>
</template>
