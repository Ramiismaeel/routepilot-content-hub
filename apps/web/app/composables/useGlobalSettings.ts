import type { ISbStoryData } from '@storyblok/vue'
import type { GlobalSettingsContent } from '@routepilot/content-model'

/**
 * Header, footer and SEO fallbacks from the `global/settings` story.
 *
 * Plain useAsyncData instead of useAsyncStoryblok: the Bridge should only
 * follow the story being edited, not every story a page happens to load.
 *
 * The key is a getter that includes the locale. The layout stays mounted when
 * the visitor switches language, so a changed key is what makes Nuxt fetch the
 * translated navigation labels; for the same locale the cached result is reused.
 */
export function useGlobalSettings() {
  const version = useStoryblokVersion()
  const { locale } = useI18n()
  const storyblokApi = useStoryblokApi()

  return useAsyncData(
    () => `global-settings:${version}:${locale.value}`,
    async () => {
      const language = storyblokLanguage(locale.value)
      const { data } = await storyblokApi.get('cdn/stories/global/settings', {
        version,
        ...(language ? { language } : {}),
      })
      return (data.story as ISbStoryData<GlobalSettingsContent>).content
    },
  )
}
