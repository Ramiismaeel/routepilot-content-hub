<script setup lang="ts">
import type { ResolvedLink } from '~/utils/links'

defineProps<{
  siteName: string
  text?: string | null
  email?: string | null
  phone?: string | null
  links: { label: string; link: ResolvedLink }[]
}>()
const year = new Date().getFullYear()
</script>
<template>
  <footer class="mt-24 bg-brand-900 text-slate-300">
    <div class="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-3 lg:px-8">
      <div>
        <p class="text-lg font-bold text-white">{{ siteName }}</p>
        <p v-if="text" class="mt-3 text-sm leading-6">{{ text }}</p>
      </div>
      <nav :aria-label="$t('nav.footer')">
        <ul class="space-y-2 text-sm">
          <li v-for="item in links" :key="item.link.href">
            <AppLink :link="item.link" class="hover:text-white">{{ item.label }}</AppLink>
          </li>
        </ul>
      </nav>
      <address class="space-y-2 text-sm not-italic">
        <p v-if="email">
          <a :href="`mailto:${email}`" class="hover:text-white">{{ email }}</a>
        </p>
        <p v-if="phone">
          <a :href="`tel:${phone.replace(/\s+/g, '')}`" class="hover:text-white">{{ phone }}</a>
        </p>
      </address>
    </div>
    <p class="border-t border-white/10 py-6 text-center text-xs">© {{ year }} {{ siteName }}</p>
  </footer>
</template>
