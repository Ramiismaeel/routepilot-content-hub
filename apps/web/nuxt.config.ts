import tailwindcss from '@tailwindcss/vite'

/**
 * One codebase, two deployments:
 * - production: published content, public token, ISR cache, no Bridge.
 * - preview:    draft content, preview token, no cache, Bridge + Visual Editor.
 * NUXT_PUBLIC_IS_PREVIEW decides which one is built (routeRules are build-time).
 */
const isPreview = process.env.NUXT_PUBLIC_IS_PREVIEW === 'true'

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: true },
  modules: ['@storyblok/nuxt', '@nuxt/image'],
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

  image: {
    provider: 'storyblok',
    storyblok: { baseURL: 'https://a.storyblok.com' },
  },

  runtimeConfig: {
    public: {
      siteUrl: 'http://localhost:3000',
      isPreview,
    },
  },

  routeRules: {
    '/**': isPreview
      ? {
          // Editors must see drafts immediately; the Visual Editor must be allowed to frame us.
          headers: {
            'Content-Security-Policy': "frame-ancestors 'self' https://app.storyblok.com",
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
