import { describe, expect, it } from 'vitest'
import { countEmptyHeadings } from './richtext.js'
import { translationState } from './translation.js'
import { isEmptyValue, richTextPlainText } from './values.js'

const doc = (...content: unknown[]) => ({ type: 'doc', content })
const heading = (text?: string) => ({
  type: 'heading',
  attrs: { level: 2 },
  content: text ? [{ type: 'text', text }] : [],
})
const paragraph = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })

describe('isEmptyValue', () => {
  it.each([
    [undefined, 'text', true],
    [null, 'text', true],
    ['', 'text', true],
    ['   ', 'textarea', true],
    ['Hello', 'text', false],
    [false, 'boolean', false],
    [0, 'number', false],
    ['', 'number', true],
    [[], 'bloks', true],
    [[{ component: 'hero' }], 'bloks', false],
    [{ id: null, filename: '' }, 'asset', true],
    [{ id: 1, filename: 'https://a.storyblok.com/f/1/x.png' }, 'asset', false],
    [{ id: '', url: '', cached_url: '', linktype: 'url' }, 'multilink', true],
    [{ id: 'uuid', url: '', cached_url: 'products/audi', linktype: 'story' }, 'multilink', false],
    [{ url: 'https://example.com', linktype: 'url' }, 'multilink', false],
    [doc(), 'richtext', true],
    [doc(paragraph('  ')), 'richtext', true],
    [doc(paragraph('Text')), 'richtext', false],
  ])('%j as %s is empty: %s', (value, type, expected) => {
    expect(isEmptyValue(value, type)).toBe(expected)
  })
})

describe('rich text', () => {
  it('joins nested text', () => {
    expect(richTextPlainText(doc(heading('A'), paragraph('B')))).toBe('AB')
  })

  it('counts headings without text, at any depth', () => {
    const nested = { type: 'blockquote', content: [heading(' ')] }
    expect(countEmptyHeadings(doc(heading('Title'), heading(), paragraph('x'), nested))).toBe(2)
    expect(countEmptyHeadings(undefined)).toBe(0)
  })
})

describe('translationState', () => {
  const block = {
    component: 'hero',
    headline: 'Ship smarter',
    headline__i18n__de: 'Klüger liefern',
    cta_label__i18n__de: '',
  }

  it('distinguishes translated, switched-on-but-empty and fallback', () => {
    expect(translationState(block, 'headline', 'text', 'de')).toBe('translated')
    expect(translationState(block, 'cta_label', 'text', 'de')).toBe('translated-empty')
    expect(translationState(block, 'subheadline', 'textarea', 'de')).toBe('not-translated')
  })
})
