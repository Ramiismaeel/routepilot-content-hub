import type { AssetFieldValue } from '@routepilot/content-model'

/** The subset of story content the SEO builder reads. All content types satisfy it. */
export interface SeoSource {
  seo_title?: string | null
  seo_description?: string | null
  og_image?: AssetFieldValue | null
  noindex?: boolean | null
}

/**
 * Picks the SEO-relevant fields from any story content (whatever its content type)
 * plus the visible title and summary used as fallbacks.
 */
export function seoFieldsFromContent(content: Record<string, unknown>, storyName: string) {
  const text = (key: string) => {
    const value = content[key]
    return typeof value === 'string' && value.trim() ? value : undefined
  }
  const image = content.og_image as AssetFieldValue | null | undefined
  const source: SeoSource = {
    seo_title: text('seo_title') ?? null,
    seo_description: text('seo_description') ?? null,
    og_image: image?.filename ? image : null,
    noindex: content.noindex === true,
  }
  return {
    content: source,
    fallbackTitle: text('name') ?? text('title') ?? storyName,
    fallbackDescription: text('summary') ?? text('excerpt'),
  }
}

export interface SeoInput {
  content: SeoSource
  /** Visible title of the story (product name, article title, story name). */
  fallbackTitle: string
  /** Visible summary or excerpt, used when no meta description is set. */
  fallbackDescription?: string | undefined
  defaultOgImage?: AssetFieldValue | null
  siteName: string
  siteUrl: string
  path: string
}

export interface SeoOutput {
  title: string
  description?: string
  ogImage?: string
  canonical: string
  robots: 'index, follow' | 'noindex, nofollow'
}

const hasImage = (asset: AssetFieldValue | null | undefined): asset is AssetFieldValue =>
  Boolean(asset?.filename)

/**
 * Builds page metadata with fallbacks, so a missing SEO field never produces an
 * empty <title>. Fallbacks are a safety net; the quality dashboard still reports
 * the missing field so editors fix it properly.
 */
export function buildSeo(input: SeoInput): SeoOutput {
  const title = input.content.seo_title?.trim() || input.fallbackTitle.trim()
  const description =
    input.content.seo_description?.trim() || input.fallbackDescription?.trim() || undefined
  const image = hasImage(input.content.og_image)
    ? input.content.og_image
    : hasImage(input.defaultOgImage)
      ? input.defaultOgImage
      : undefined

  const base = input.siteUrl.replace(/\/+$/, '')
  const path = input.path === '/' ? '/' : `/${input.path.replace(/^\/+|\/+$/g, '')}`

  return {
    title: title === input.siteName ? title : `${title} | ${input.siteName}`,
    ...(description ? { description } : {}),
    ...(image ? { ogImage: image.filename } : {}),
    canonical: `${base}${path}`,
    robots: input.content.noindex ? 'noindex, nofollow' : 'index, follow',
  }
}
