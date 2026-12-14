import { DEFAULT_LOCALE } from '@routepilot/content-model'

/** Locale served without a URL prefix. Matches Storyblok's default language; defined once in the content model. */
export { DEFAULT_LOCALE }
/**
 * The `language` parameter for the Content Delivery API.
 * Storyblok's default language is requested without one; every other locale
 * uses its code as configured in Settings → Internationalization (e.g. `de`).
 */
export function storyblokLanguage(
  locale: string,
  defaultLocale = DEFAULT_LOCALE,
): string | undefined {
  return locale === defaultLocale ? undefined : locale
}
