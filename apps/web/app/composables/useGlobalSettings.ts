import type { ISbStoryData } from '@storyblok/vue'
import type { GlobalSettingsContent } from '@routepilot/content-model'

/**
 * Header, footer and SEO fallbacks from the `global/settings` story.
 *
 * Plain useAsyncData instead of useAsyncStoryblok: the Bridge should only
 * follow the story being edited, not every story a page happens to load.
 * The fixed key means Nuxt reuses the result across client-side navigations.
 */
export function useGlobalSettings() {
  const version = useStoryblokVersion()
  const storyblokApi = useStoryblokApi()

  return useAsyncData('global-settings', async () => {
    const { data } = await storyblokApi.get('cdn/stories/global/settings', { version })
    return (data.story as ISbStoryData<GlobalSettingsContent>).content
  })
}
