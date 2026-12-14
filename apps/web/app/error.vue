<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const notFound = computed(() => props.error.statusCode === 404)

// The error page renders outside the layout, so it sets <html lang> itself.
const { t, localeProperties } = useI18n()
const localePath = useLocalePath()

const title = computed(() => (notFound.value ? t('error.notFoundTitle') : t('error.genericTitle')))

useHead({ htmlAttrs: { lang: () => localeProperties.value.language } })
useSeoMeta({
  title: () => `${title.value} | RoutePilot`,
  robots: 'noindex, nofollow',
})
</script>
<template>
  <main class="flex min-h-screen items-center justify-center bg-brand-50 px-4">
    <div class="max-w-md text-center">
      <p class="text-sm font-semibold text-brand-600">{{ error.statusCode }}</p>
      <h1 class="mt-2 text-3xl font-bold tracking-tight text-brand-900">{{ title }}</h1>
      <p class="mt-4 text-slate-600">
        {{ notFound ? $t('error.notFoundText') : $t('error.genericText') }}
      </p>
      <button
        type="button"
        class="mt-8 rounded-md bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-700"
        @click="clearError({ redirect: localePath('/') })"
      >
        {{ $t('error.backHome') }}
      </button>
    </div>
  </main>
</template>
