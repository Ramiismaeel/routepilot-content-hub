<script setup lang="ts">
import type { ResolvedLink } from '~/utils/links'

defineProps<{ siteName: string; links: { label: string; link: ResolvedLink }[] }>()
const open = ref(false)
const route = useRoute()
watch(
  () => route.fullPath,
  () => (open.value = false),
)
</script>
<template>
  <header class="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
    <div class="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
      <NuxtLink to="/" class="text-lg font-bold text-brand-900">{{ siteName }}</NuxtLink>

      <nav aria-label="Main" class="hidden md:block">
        <ul class="flex gap-8 text-sm font-medium">
          <li v-for="item in links" :key="item.link.href">
            <AppLink :link="item.link" class="text-slate-700 hover:text-brand-600">
              {{ item.label }}
            </AppLink>
          </li>
        </ul>
      </nav>

      <button
        type="button"
        class="rounded-md p-2 text-slate-700 md:hidden"
        :aria-expanded="open"
        aria-controls="mobile-nav"
        @click="open = !open"
      >
        <span class="sr-only">Menu</span>
        <!-- hamburger icon: copy the 3-line svg from the attached SiteHeader.vue -->
      </button>
    </div>

    <nav v-if="open" id="mobile-nav" aria-label="Main" class="border-t border-slate-200 md:hidden">
      <ul class="space-y-1 px-4 py-3">
        <li v-for="item in links" :key="item.link.href">
          <AppLink :link="item.link" class="block rounded-md px-3 py-2 hover:bg-slate-50">
            {{ item.label }}
          </AppLink>
        </li>
      </ul>
    </nav>
  </header>
</template>
