/**
 * Locales of the Storyblok space and the website.
 *
 * `en` is the space's default language: field values without a suffix are English.
 * `de` is added in Settings > Internationalization; its values arrive as
 * `field__i18n__de` in the Management API and as the resolved value when the
 * Content Delivery API is called with `language: 'de'`.
 *
 * Adding French later = add 'fr' here + in the Storyblok space settings.
 */
export const DEFAULT_LOCALE = 'en'
export const LOCALES = ['en', 'de'] as const
export type Locale = (typeof LOCALES)[number]

export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value)
}
