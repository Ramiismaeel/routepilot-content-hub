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
      <NuxtLinkLocale to="/" class="text-lg font-bold text-brand-900">{{
        siteName
      }}</NuxtLinkLocale>

      <nav :aria-label="$t('nav.main')" class="hidden md:block">
        <ul class="flex gap-8 text-sm font-medium">
          <li v-for="item in links" :key="item.link.href">
            <AppLink :link="item.link" class="text-slate-700 hover:text-brand-600">
              {{ item.label }}
            </AppLink>
          </li>
        </ul>
      </nav>

      <LanguageSwitcher class="hidden md:block" />

      <button
        type="button"
        class="rounded-md p-2 text-slate-700 md:hidden"
        :aria-expanded="open"
        aria-controls="mobile-nav"
        @click="open = !open"
      >
        <span class="sr-only">{{ $t('nav.menu') }}</span>
        <svg viewBox="0 0 24 24" class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
    </div>

    <div v-if="open" id="mobile-nav" class="border-t border-slate-200 px-4 py-3 md:hidden">
      <nav :aria-label="$t('nav.main')">
        <ul class="space-y-1">
          <li v-for="item in links" :key="item.link.href">
            <AppLink :link="item.link" class="block rounded-md px-3 py-2 hover:bg-slate-50">
              {{ item.label }}
            </AppLink>
          </li>
        </ul>
      </nav>
      <LanguageSwitcher class="mt-3 border-t border-slate-200 pt-3" />
    </div>
  </header>
</template>
