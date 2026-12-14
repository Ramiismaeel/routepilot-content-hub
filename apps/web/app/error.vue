<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const notFound = computed(() => props.error.statusCode === 404)

useSeoMeta({
  title: () =>
    notFound.value ? 'Page not found | RoutePilot' : 'Something went wrong | RoutePilot',
  robots: 'noindex, nofollow',
})
</script>
<template>
  <main class="flex min-h-screen items-center justify-center bg-brand-50 px-4">
    <div class="max-w-md text-center">
      <p class="text-sm font-semibold text-brand-600">{{ error.statusCode }}</p>
      <h1 class="mt-2 text-3xl font-bold tracking-tight text-brand-900">
        {{ notFound ? 'Page not found' : 'Something went wrong' }}
      </h1>
      <p class="mt-4 text-slate-600">
        {{
          notFound
            ? 'The page you are looking for does not exist or has moved.'
            : 'We could not load this page. Please try again in a moment.'
        }}
      </p>
      <button
        type="button"
        class="mt-8 rounded-md bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-700"
        @click="clearError({ redirect: '/' })"
      >
        Back to the homepage
      </button>
    </div>
  </main>
</template>
