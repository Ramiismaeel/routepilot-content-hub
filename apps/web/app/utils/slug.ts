/**
 * Maps a Nuxt catch-all route param to a Storyblok story slug.
 *   []                      -> 'home'
 *   ['products', 'fleet']   -> 'products/fleet'
 */
export function storySlugFromParams(param: string | string[] | undefined): string {
  const parts = (Array.isArray(param) ? param : param ? [param] : [])
    .map((p) => p.trim())
    .filter(Boolean)
  return parts.length ? parts.join('/').toLowerCase() : 'home'
}

/**
 * Stories that exist for editors but must never be served as pages.
 * `global/settings` is shown in the preview build only, so editors can see
 * header/footer changes in the Visual Editor.
 */
export function isRoutableSlug(slug: string, isPreview: boolean): boolean {
  if (slug === 'global' || slug.startsWith('global/')) return isPreview
  return true
}
