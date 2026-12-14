import type { AssetFieldValue } from '@routepilot/content-model'
import type { MaybeRefOrGetter } from 'vue'
import type { SeoSource } from '~/utils/seo'

interface StorySeoOptions {
  content: SeoSource
  fallbackTitle: string
  fallbackDescription?: string
}

/** Sets <title>, meta description, Open Graph, robots and canonical for a story page. */
export function useStorySeo(options: MaybeRefOrGetter<StorySeoOptions | undefined>) {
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
  useHead({
    link: () => (seo.value ? [{ rel: 'canonical', href: seo.value.canonical }] : []),
  })
}
