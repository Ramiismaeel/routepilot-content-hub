<script setup lang="ts">
import type { TestimonialBlok } from '@routepilot/content-model'

defineProps<{ blok: TestimonialBlok }>()
</script>

<template>
  <section v-editable="blok" class="bg-slate-50 py-20">
    <figure class="mx-auto max-w-3xl px-4 text-center sm:px-6">
      <blockquote class="text-2xl font-medium leading-relaxed text-brand-900">
        “{{ blok.quote }}”
      </blockquote>
      <figcaption class="mt-8 flex items-center justify-center gap-4">
        <AssetImage
          :asset="blok.avatar"
          :width="56"
          :height="56"
          sizes="56px"
          class="h-14 w-14 rounded-full object-cover"
        />
        <div class="text-left">
          <p class="font-semibold text-brand-900">{{ blok.author_name }}</p>
          <p class="text-sm text-slate-600">
            {{ [blok.author_role, blok.company].filter(Boolean).join(', ') }}
          </p>
        </div>
      </figcaption>
    </figure>
  </section>
</template>
