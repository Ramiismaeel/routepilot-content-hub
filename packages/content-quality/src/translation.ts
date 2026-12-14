import type { BlockContent } from './types.js'
import { isEmptyValue, translationKey } from './values.js'

/**
 * translated:       the editor switched the field to this language and filled it in
 * translated-empty: switched to this language but left empty (the page shows nothing)
 * not-translated:   no own value; the website falls back to the default language
 */
export type TranslationState = 'translated' | 'translated-empty' | 'not-translated'

export function translationState(
  block: BlockContent,
  field: string,
  type: string,
  locale: string,
): TranslationState {
  const key = translationKey(field, locale)
  if (!(key in block)) return 'not-translated'
  return isEmptyValue(block[key], type) ? 'translated-empty' : 'translated'
}
