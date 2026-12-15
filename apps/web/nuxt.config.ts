import tailwindcss from '@tailwindcss/vite'
import { DEFAULT_LOCALE } from './app/utils/locale'

/**
 * One codebase, two deployments:
 * - production: published content, public token, ISR cache, no Bridge.
 * - preview:    draft content, preview token, no cache, Bridge + Visual Editor.
 * NUXT_PUBLIC_IS_PREVIEW decides which one is built (routeRules are build-time).
 */
const isPreview = process.env.NUXT_PUBLIC_IS_PREVIEW === 'true'
const siteUrl = process.env.NUXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: true },
  modules: ['@storyblok/nuxt', '@nuxt/image', '@nuxtjs/i18n'],
  css: ['~/assets/css/main.css'],
  vite: { plugins: [tailwindcss()] },

  storyblok: {
    // Read at build time and exposed to the browser (public runtime config).
    // Only the read-only Content Delivery token goes here, never a Management API token.
    accessToken: process.env.NUXT_PUBLIC_STORYBLOK_ACCESS_TOKEN,
    apiOptions: { region: 'eu' },
    // Loads the bundled Bridge only inside the Visual Editor, and only in preview builds.
    bridge: isPreview,
  },
  i18n: {
    // en without prefix (/products), every other locale prefixed (/de/products).
    strategy: 'prefix_except_default',
    defaultLocale: DEFAULT_LOCALE,
    // `code` = URL prefix and Storyblok language code; `language` = BCP 47 tag for
    // <html lang>, hreflang and og:locale. A new locale is one entry here, one
    // message file, and the same language added in Storyblok.
    locales: [
      { code: 'en', language: 'en-GB', name: 'English', file: 'en.json' },
      { code: 'de', language: 'de-DE', name: 'Deutsch', file: 'de.json' },
    ],
    // Absolute URLs for hreflang and canonical links.
    baseUrl: siteUrl,
    // No redirect based on Accept-Language: every URL always serves one language,
    // so pages stay cacheable (ISR) and crawlable. Visitors switch via the header.
    detectBrowserLanguage: false,
    // UI message options (fallbackLocale) live in i18n/i18n.config.ts, loaded by convention.
  },

  image: {
    provider: 'storyblok',
    storyblok: { baseURL: 'https://a.storyblok.com' },
  },

  runtimeConfig: {
    public: {
      siteUrl,
      isPreview,
    },
  },

  routeRules: {
    '/**': isPreview
      ? {
          // Editors must see drafts immediately; the Visual Editor must be allowed to frame us.
          headers: {
            'Content-Security-Policy': "frame-ancestors 'self' https://app.storyblok.com",
            // Drafts must never end up in a search index, whatever the page's SEO fields say.
            'X-Robots-Tag': 'noindex, nofollow',
          },
        }
      : {
          // Cached HTML, regenerated in the background at most every 5 minutes (Vercel ISR).
          isr: 300,
          headers: { 'Content-Security-Policy': "frame-ancestors 'self'" },
        },
  },

  typescript: {
    strict: true,
  },
})
