<script setup lang="ts">
const { data: settings } = await useGlobalSettings()

const siteName = computed(() => settings.value?.site_name || 'RoutePilot')
const mainLinks = computed(() => navigationItems(settings.value?.main_navigation))
const footerLinks = computed(() => navigationItems(settings.value?.footer_navigation))

useHead({ htmlAttrs: { lang: 'en' } })
</script>
<template>
  <div class="flex min-h-screen flex-col">
    <a
      href="#main"
      class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2"
    >
      Skip to content
    </a>
    <!-- The site still renders if global settings fail to load: header/footer just fall back. -->
    <SiteHeader :site-name="siteName" :links="mainLinks" />
    <main id="main" class="flex-1">
      <slot />
    </main>
    <SiteFooter
      :site-name="siteName"
      :text="settings?.footer_text"
      :email="settings?.contact_email"
      :phone="settings?.contact_phone"
      :links="footerLinks"
    />
  </div>
</template>
