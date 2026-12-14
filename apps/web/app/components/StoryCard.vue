<script setup lang="ts">
import type { AssetFieldValue } from '@routepilot/content-model'

defineProps<{
  title: string
  text?: string | null
  href: string
  image?: AssetFieldValue | null
  meta?: string
}>()
</script>
<template>
  <NuxtLinkLocale
    :to="href"
    class="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-lg"
  >
    <div class="aspect-[16/9] bg-slate-100">
      <AssetImage
        :asset="image"
        sizes="sm:100vw md:50vw lg:400px"
        class="h-full w-full object-cover"
      />
    </div>
    <div class="flex flex-1 flex-col p-6">
      <p v-if="meta" class="text-xs font-semibold uppercase tracking-wide text-accent-500">
        {{ meta }}
      </p>
      <h3 class="mt-1 text-lg font-semibold text-brand-900 group-hover:text-brand-600">
        {{ title }}
      </h3>
      <p v-if="text" class="mt-2 line-clamp-3 text-sm text-slate-600">{{ text }}</p>
    </div>
  </NuxtLinkLocale>
</template>
