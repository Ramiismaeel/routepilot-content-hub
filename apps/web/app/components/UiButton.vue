<script setup lang="ts">
import type { ResolvedLink } from '~/utils/links'

withDefaults(
  defineProps<{ link: ResolvedLink; variant?: 'primary' | 'secondary' | 'inverted' }>(),
  {
    variant: 'primary',
  },
)

const classes = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700',
  secondary: 'border border-brand-600 text-brand-700 hover:bg-brand-50',
  inverted: 'bg-white text-brand-900 hover:bg-brand-50',
}
</script>
<template>
  <AppLink
    :link="link"
    class="inline-flex items-center rounded-md px-5 py-3 text-sm font-semibold transition-colors"
    :class="classes[variant]"
  >
    <slot />
  </AppLink>
</template>
