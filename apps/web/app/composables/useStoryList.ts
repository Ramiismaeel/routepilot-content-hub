import type { ISbStoryData } from '@storyblok/vue'

interface StoryListOptions {
  /** Folder slug, e.g. 'products'. */
  folder: string
  /** Only stories of this content type (also skips a folder start page of another type). */
  contentType: string
  sortBy?: string
}

/**
 * Lists the stories of one folder for the overview pages.
 * 100 per page is the Content Delivery API maximum; pagination is added when a
 * folder can realistically outgrow it.
 */
export function useStoryList<T>(options: StoryListOptions) {
  const version = useStoryblokVersion()
  const { locale } = useI18n()
  const storyblokApi = useStoryblokApi()
  const language = storyblokLanguage(locale.value)

  return useAsyncData(`story-list:${options.folder}:${locale.value}:${version}`, async () => {
    try {
      const { data } = await storyblokApi.get('cdn/stories', {
        version,
        starts_with: `${options.folder}/`,
        content_type: options.contentType,
        sort_by: options.sortBy ?? 'position:asc',
        per_page: 100,
        ...(language ? { language } : {}),
      })
      return data.stories as ISbStoryData<T>[]
    } catch (error) {
      console.error(
        `[storyblok] cdn/stories in ${options.folder}/ (${version}) failed: ${describeStoryblokError(error)}`,
      )
      // Same reason as in useStory: only createError() errors keep their status in production.
      throw createError({ statusCode: 502, statusMessage: 'Content could not be loaded' })
    }
  })
}
