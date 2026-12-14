<script setup lang="ts">
import type { ResolvedLink } from '~/utils/links'

/** Internal links use NuxtLink (client-side navigation); external ones get safe rel attributes. */
defineProps<{ link: ResolvedLink }>()
</script>
<template>
  <a
    v-if="link.external"
    :href="link.href"
    :target="link.target"
    :rel="link.target === '_blank' ? 'noopener noreferrer' : undefined"
  >
    <slot />
  </a>
  <!-- Internal paths come from Storyblok without a locale; NuxtLinkLocale adds it (/de/...). -->
  <NuxtLinkLocale v-else :to="link.href" :target="link.target">
    <slot />
  </NuxtLinkLocale>
</template>
