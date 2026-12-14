/**
 * vue-i18n options for the UI strings in i18n/locales/*.json.
 * A key missing in de.json shows the English text instead of the raw key.
 */
export default defineI18nConfig(() => ({
  fallbackLocale: 'en',
}))
