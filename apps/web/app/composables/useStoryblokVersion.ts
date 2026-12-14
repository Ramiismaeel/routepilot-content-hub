/** 'draft' only in the preview build. Production can never request drafts. */
export function useStoryblokVersion(): 'draft' | 'published' {
  return useRuntimeConfig().public.isPreview ? 'draft' : 'published'
}
