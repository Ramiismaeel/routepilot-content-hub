<script setup lang="ts">
import type { FeatureItemBlok } from '@routepilot/content-model'

const props = defineProps<{ blok: FeatureItemBlok }>()
const link = computed(() => resolveLink(props.blok.link))
</script>

<template>
  <article v-editable="blok" class="rounded-xl border border-slate-200 bg-white p-6">
    <AssetImage :asset="blok.icon" :width="48" :height="48" sizes="48px" class="mb-4 h-12 w-12" />
    <h3 class="text-lg font-semibold text-brand-900">{{ blok.title }}</h3>
    <p v-if="blok.description" class="mt-2 text-slate-600">{{ blok.description }}</p>
    <AppLink
      v-if="link"
      :link="link"
      class="mt-4 inline-block text-sm font-semibold text-brand-600"
    >
      {{ $t('feature.learnMore') }}
      <span class="sr-only">{{ $t('feature.learnMoreAbout', { title: blok.title }) }}</span>
      <span aria-hidden="true">→</span>
    </AppLink>
  </article>
</template>
