import type { ISbStoryData } from '@storyblok/vue'

/**
 * Fetches one story by slug, with live preview in the Visual Editor.
 *
 * Why not the SDK's useAsyncStoryblok: the Storyblok client rejects with a
 * plain object, and Nuxt masks plain-object errors to a generic 500 in
 * production SSR (it only trusts errors created with createError). A missing
 * story would then be a 500 instead of a 404, but only in production, never in
 * `nuxt dev`. Converting the error here keeps 404s as 404s everywhere.
 */
export async function useStory<T>(slug: string, options: { resolveRelations?: string[] } = {}) {
  const { isPreview } = useRuntimeConfig().public
  const version = useStoryblokVersion()
  const { locale } = useI18n()
  const storyblokApi = useStoryblokApi()

  const relations = options.resolveRelations ?? []
  const language = storyblokLanguage(locale.value)

  const result = await useAsyncData(`story:${version}:${locale.value}:${slug}`, async () => {
    try {
      const { data } = await storyblokApi.get(`cdn/stories/${slug}`, {
        version,
        resolve_relations: relations.join(','),
        ...(language ? { language } : {}),
      })
      return data.story as ISbStoryData<T>
    } catch (error) {
      console.error(
        `[storyblok] cdn/stories/${slug} (${version}) failed: ${describeStoryblokError(error)}`,
      )
      const statusCode = storyblokErrorStatus(error)
      throw createError({
        statusCode,
        statusMessage: statusCode === 404 ? 'Page not found' : 'Content could not be loaded',
      })
    }
  })

  // Live preview: only in the preview build, only in the browser. The Bridge
  // itself only loads when the page runs inside the Visual Editor.
  const storyId = result.data.value?.id
  if (import.meta.client && isPreview && storyId) {
    onNuxtReady(() => {
      useStoryblokBridge(
        storyId,
        (updated) => {
          result.data.value = updated as ISbStoryData<T>
        },
        { resolveRelations: relations },
      )
    })
  }

  return result
}
