import { describe, expect, it } from 'vitest'
import { DEFAULT_LOCALE, LOCALES, isLocale } from './locales.js'

describe('locales', () => {
  it('includes the default locale', () => {
    expect(LOCALES).toContain(DEFAULT_LOCALE)
  })

  it('narrows known locale strings', () => {
    expect(isLocale('de')).toBe(true)
    expect(isLocale('fr')).toBe(false)
    expect(isLocale('DE')).toBe(false)
  })
})
