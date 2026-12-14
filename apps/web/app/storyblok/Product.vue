<script setup lang="ts">
import type { ProductContent } from '@routepilot/content-model'

defineProps<{ blok: ProductContent }>()
</script>

<template>
  <article v-editable="blok">
    <header class="bg-brand-50">
      <div
        class="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:px-8"
      >
        <div>
          <p class="text-sm font-semibold uppercase tracking-wide text-accent-500">
            {{ $t('product.eyebrow') }}
          </p>
          <h1 class="mt-2 text-4xl font-bold tracking-tight text-brand-900">{{ blok.name }}</h1>
          <p v-if="blok.tagline" class="mt-3 text-xl text-brand-700">{{ blok.tagline }}</p>
          <p class="mt-6 text-lg text-slate-600">{{ blok.summary }}</p>
        </div>
        <AssetImage
          :asset="blok.image"
          priority
          sizes="sm:100vw lg:50vw"
          class="w-full rounded-2xl shadow-xl"
        />
      </div>
    </header>

    <section
      v-if="blok.key_features?.length"
      class="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-2 lg:grid-cols-4 lg:px-8"
    >
      <StoryblokComponent v-for="item in blok.key_features" :key="item._uid" :blok="asBlok(item)" />
    </section>

    <StoryblokComponent
      v-for="section in blok.body ?? []"
      :key="section._uid"
      :blok="asBlok(section)"
    />
  </article>
</template>
