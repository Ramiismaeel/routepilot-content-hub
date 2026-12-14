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
  <NuxtLink v-else :to="link.href" :target="link.target">
    <slot />
  </NuxtLink>
</template>
