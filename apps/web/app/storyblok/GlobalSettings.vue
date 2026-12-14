<script setup lang="ts">
import type { GlobalSettingsContent } from '@routepilot/content-model'

/**
 * Only reachable in the preview build: lets editors see header and footer
 * changes live in the Visual Editor while editing `global/settings`.
 */
defineProps<{ blok: GlobalSettingsContent }>()
</script>

<template>
  <div v-editable="blok" class="space-y-16 py-10">
    <p class="mx-auto max-w-7xl px-4 text-sm text-slate-500">
      Preview of the global settings. This story is not a page on the live site.
    </p>
    <SiteHeader :site-name="blok.site_name" :links="navigationItems(blok.main_navigation)" />
    <SiteFooter
      :site-name="blok.site_name"
      :text="blok.footer_text"
      :email="blok.contact_email"
      :phone="blok.contact_phone"
      :links="navigationItems(blok.footer_navigation)"
    />
  </div>
</template>
