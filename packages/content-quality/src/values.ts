import type { BlockContent } from './types.js'

/** Key of a translated value in Management API content: `headline__i18n__de`. */
export function translationKey(field: string, locale: string): string {
  return `${field}__i18n__${locale}`
}

type RichTextNode = { type?: string; text?: string; content?: RichTextNode[] }

/** All text inside a rich text node, concatenated. */
export function richTextPlainText(node: unknown): string {
  if (!node || typeof node !== 'object') return ''
  const { text, content } = node as RichTextNode
  const own = typeof text === 'string' ? text : ''
  return own + (Array.isArray(content) ? content.map(richTextPlainText).join('') : '')
}

/**
 * Whether a field value counts as "not filled in" for its field type.
 * Whitespace-only text is empty: Storyblok's own required check accepts it,
 * but a heading of three spaces is still a missing heading.
 */
export function isEmptyValue(value: unknown, type: string): boolean {
  if (value === null || value === undefined) return true
  switch (type) {
    case 'boolean':
      return false
    case 'number':
      return value === ''
    case 'richtext':
      return richTextPlainText(value).trim() === ''
    case 'asset':
      return !(value as { filename?: unknown }).filename
    case 'multilink': {
      const link = value as { id?: string; url?: string; cached_url?: string; email?: string }
      return !(link.id || link.url || link.cached_url || link.email)
    }
    default:
      if (typeof value === 'string') return value.trim() === ''
      if (Array.isArray(value)) return value.length === 0
      return false
  }
}

/** The value a field shows in a locale, if the block has one stored for it. */
export function storedValue(
  block: BlockContent,
  field: string,
  locale: string,
  defaultLocale: string,
) {
  return locale === defaultLocale ? block[field] : block[translationKey(field, locale)]
}
