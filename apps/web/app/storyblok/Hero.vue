<script setup lang="ts">
import type { HeroBlok } from '@routepilot/content-model'

const props = defineProps<{ blok: HeroBlok }>()
const cta = computed(() => resolveLink(props.blok.cta_link))
const background = computed(() => props.blok.layout === 'image_background')
</script>

<template>
  <section
    v-editable="blok"
    class="relative overflow-hidden"
    :class="background ? 'bg-brand-900 text-white' : 'bg-brand-50'"
  >
    <AssetImage
      v-if="background"
      :asset="blok.image"
      priority
      class="absolute inset-0 h-full w-full object-cover opacity-30"
    />
    <div
      class="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-28"
    >
      <div>
        <h1 class="text-4xl font-bold tracking-tight sm:text-5xl">{{ blok.headline }}</h1>
        <p v-if="blok.subheadline" class="mt-6 text-lg" :class="background ? '' : 'text-slate-600'">
          {{ blok.subheadline }}
        </p>
        <UiButton
          v-if="cta && blok.cta_label"
          :link="cta"
          :variant="background ? 'inverted' : 'primary'"
          class="mt-8"
        >
          {{ blok.cta_label }}
        </UiButton>
      </div>
      <AssetImage
        v-if="!background"
        :asset="blok.image"
        priority
        sizes="sm:100vw lg:50vw"
        class="w-full rounded-2xl shadow-xl"
      />
    </div>
  </section>
</template>
