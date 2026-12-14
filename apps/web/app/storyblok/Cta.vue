<script setup lang="ts">
import type { CtaBlok } from '@routepilot/content-model'

const props = defineProps<{ blok: CtaBlok }>()
const link = computed(() => resolveLink(props.blok.button_link))
const primary = computed(() => (props.blok.variant ?? 'primary') === 'primary')
</script>

<template>
  <section v-editable="blok" class="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
    <div
      class="rounded-2xl px-8 py-14 text-center"
      :class="primary ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-900'"
    >
      <h2 class="text-3xl font-bold tracking-tight">{{ blok.headline }}</h2>
      <p v-if="blok.text" class="mx-auto mt-4 max-w-2xl text-lg opacity-90">{{ blok.text }}</p>
      <UiButton v-if="link" :link="link" :variant="primary ? 'inverted' : 'primary'" class="mt-8">
        {{ blok.button_label }}
      </UiButton>
    </div>
  </section>
</template>
