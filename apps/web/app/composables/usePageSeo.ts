import type { AssetFieldValue } from '@routepilot/content-model'
import type { MaybeRefOrGetter } from 'vue'
import type { SeoSource } from '~/utils/seo'

interface PageSeoOptions {
  content: SeoSource
  fallbackTitle: string
  fallbackDescription?: string
}

/**
 * Sets <title>, meta description, Open Graph and robots for a page.
 * The canonical link, hreflang alternates and og:locale come from the i18n
 * module in the layout (useLocaleHead), so there is exactly one canonical tag.
 */
export function usePageSeo(options: MaybeRefOrGetter<PageSeoOptions | undefined>) {
  const route = useRoute()
  const { siteUrl } = useRuntimeConfig().public
  const { data: settings } = useGlobalSettings()

  const seo = computed(() => {
    const value = toValue(options)
    if (!value) return undefined
    return buildSeo({
      ...value,
      defaultOgImage: settings.value?.default_og_image as AssetFieldValue | undefined,
      siteName: settings.value?.site_name || 'RoutePilot',
      siteUrl,
      path: route.path,
    })
  })

  useSeoMeta({
    title: () => seo.value?.title,
    description: () => seo.value?.description,
    ogTitle: () => seo.value?.title,
    ogDescription: () => seo.value?.description,
    ogImage: () => seo.value?.ogImage,
    ogUrl: () => seo.value?.canonical,
    ogType: 'website',
    twitterCard: 'summary_large_image',
    robots: () => seo.value?.robots,
  })
}
