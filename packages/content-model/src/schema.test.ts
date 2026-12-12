import { validateSchema } from '@storyblok/schema'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { contentTypes } from './content-types.js'
import { type PageContent, type StatisticItemBlok, schema } from './schema.js'

const blocks = Object.values(schema.blocks)

/** Text fields that hold names or identifiers and are deliberately not translated. */
const NOT_TRANSLATED = new Set([
  'author_name',
  'client_name',
  'company',
  'site_name',
  'contact_email',
  'contact_phone',
])

describe('content model schema', () => {
  it("passes Storyblok's own schema validation", () => {
    const result = validateSchema(schema)
    expect(result.issues).toEqual([])
    expect(result.ok).toBe(true)
  })

  it('uses unique snake_case block names', () => {
    const names = blocks.map((b) => b.name)
    expect(new Set(names).size).toBe(names.length)
    for (const name of names) expect(name).toMatch(/^[a-z]+(_[a-z]+)*$/)
  })

  it('gives every routable content type the SEO fields', () => {
    const routable = contentTypes.filter((b) => b.name !== 'global_settings')
    for (const block of routable) {
      const fieldNames = block.fields.map((f) => f.name)
      expect(fieldNames, block.name).toEqual(
        expect.arrayContaining(['seo_title', 'seo_description', 'og_image', 'noindex']),
      )
    }
  })

  it('marks every editor-facing text field translatable unless it is a name or identifier', () => {
    const untranslated = blocks.flatMap((block) =>
      block.fields
        .filter((f) => ['text', 'textarea', 'richtext', 'markdown'].includes(f.type))
        .filter((f) => !('translatable' in f && f.translatable) && !NOT_TRANSLATED.has(f.name))
        .map((f) => `${block.name}.${f.name}`),
    )
    expect(untranslated).toEqual([])
  })

  it('restricts every bloks field to an explicit allow list', () => {
    const unrestricted = blocks.flatMap((block) =>
      block.fields
        .filter((f) => f.type === 'bloks' && !('allow' in f && f.allow))
        .map((f) => `${block.name}.${f.name}`),
    )
    expect(unrestricted).toEqual([])
  })

  it('infers delivered content types from the schema', () => {
    expectTypeOf<PageContent['component']>().toEqualTypeOf<'page'>()
    expectTypeOf<StatisticItemBlok['value']>().toEqualTypeOf<string>()
    type BodyComponents = NonNullable<PageContent['body']>[number]['component']
    expectTypeOf<BodyComponents>().toEqualTypeOf<
      | 'hero'
      | 'feature_grid'
      | 'testimonial'
      | 'cta'
      | 'rich_text_section'
      | 'image_section'
      | 'statistics_section'
    >()
  })
})
