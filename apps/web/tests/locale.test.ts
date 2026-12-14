import { describe, expect, it } from 'vitest'
import { DEFAULT_LOCALE, storyblokLanguage } from '../app/utils/locale'

describe('storyblokLanguage', () => {
  it('requests the default language without a language parameter', () => {
    expect(storyblokLanguage(DEFAULT_LOCALE)).toBeUndefined()
    expect(storyblokLanguage('en', 'en')).toBeUndefined()
  })

  it('passes every other locale as its Storyblok language code', () => {
    expect(storyblokLanguage('de')).toBe('de')
    expect(storyblokLanguage('en', 'de')).toBe('en')
  })
})
