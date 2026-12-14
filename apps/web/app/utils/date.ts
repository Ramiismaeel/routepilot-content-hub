/**
 * Storyblok datetime fields look like "2026-12-01 09:30" (UTC, no timezone suffix).
 * Returns null for empty or invalid values instead of rendering "Invalid Date".
 */
export function formatStoryblokDate(value: string | undefined, locale = 'en-GB'): string | null {
  if (!value) return null
  const date = new Date(`${value.replace(' ', 'T')}Z`)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(date)
}
