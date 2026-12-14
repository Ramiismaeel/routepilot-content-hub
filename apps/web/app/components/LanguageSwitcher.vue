<script setup lang="ts">
/**
 * Links to the current page in every locale. Real links (not a select + JS),
 * so crawlers and visitors without JavaScript can follow them too.
 */
const { locale, locales } = useI18n()
const switchLocalePath = useSwitchLocalePath()
</script>
<template>
  <nav :aria-label="$t('nav.language')">
    <ul class="flex gap-1 text-sm">
      <li v-for="item in locales" :key="item.code">
        <NuxtLink
          :to="switchLocalePath(item.code)"
          :hreflang="item.language"
          :lang="item.language"
          :aria-current="item.code === locale ? 'true' : undefined"
          class="rounded px-2 py-1 font-semibold uppercase"
          :class="
            item.code === locale
              ? 'bg-brand-50 text-brand-900'
              : 'text-slate-600 hover:text-brand-600'
          "
        >
          <span aria-hidden="true">{{ item.code }}</span>
          <span class="sr-only">{{ item.name }}</span>
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>
