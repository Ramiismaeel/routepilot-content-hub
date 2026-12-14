import { describe, expect, it } from 'vitest'
import { auditStory, routePilotAuditOptions as options } from './index.js'
import type { BlockContent, Issue } from './index.js'

const image = {
  id: 1,
  filename: 'https://a.storyblok.com/f/1/1200x630/truck.jpg',
  alt: 'A truck at a depot',
}
const link = { id: '', url: 'https://routepilot.example/contact', cached_url: '', linktype: 'url' }

/** An override of `undefined` removes the key, like a field whose translation was never switched on. */
const merge = (base: Record<string, unknown>, overrides: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries({ ...base, ...overrides }).filter(([, value]) => value !== undefined),
  )

/** A hero that passes every rule in both locales. */
const hero = (overrides: Record<string, unknown> = {}) =>
  merge(
    {
      _uid: 'hero-1',
      component: 'hero',
      headline: 'Ship smarter across Europe',
      headline__i18n__de: 'Klüger liefern in Europa',
      subheadline: 'Route planning for carriers',
      subheadline__i18n__de: 'Routenplanung für Spediteure',
      image,
      cta_label: 'Book a demo',
      cta_label__i18n__de: 'Demo buchen',
      cta_link: link,
    },
    overrides,
  ) as BlockContent

const page = (body: BlockContent[], overrides: Record<string, unknown> = {}) => ({
  id: 1,
  name: 'Home',
  full_slug: 'home',
  content: merge(
    {
      _uid: 'page-1',
      component: 'page',
      body,
      seo_title: 'RoutePilot',
      seo_title__i18n__de: 'RoutePilot',
      seo_description: 'Logistics software',
      seo_description__i18n__de: 'Logistiksoftware',
    },
    overrides,
  ) as BlockContent,
})

const rules = (issues: Issue[]) => issues.map((i) => [i.rule, i.severity, i.locale ?? '*', i.path])

describe('auditStory', () => {
  it('reports nothing for complete content', () => {
    const audit = auditStory(page([hero()]), options)
    expect(audit.issues).toEqual([])
    expect(audit).toMatchObject({
      status: 'ok',
      contentType: 'page',
      counts: { error: 0, warning: 0 },
    })
  })

  it('reports missing required fields and images in nested blocks, with path and uid', () => {
    const audit = auditStory(
      page([hero({ headline: ' ', image: { id: null, filename: '' } })]),
      options,
    )
    expect(rules(audit.issues)).toEqual([
      ['missing-required-field', 'error', 'en', 'body.0.headline'],
      ['missing-image', 'error', '*', 'body.0.image'],
    ])
    expect(audit.issues[0]).toMatchObject({
      component: 'hero',
      blockUid: 'hero-1',
      field: 'headline',
    })
    expect(audit.status).toBe('incomplete')
  })

  describe('translations', () => {
    it('treats a missing __i18n__ key as not translated (fallback): warning', () => {
      const audit = auditStory(page([hero({ headline__i18n__de: undefined })]), options)
      expect(rules(audit.issues)).toEqual([
        ['missing-translation', 'warning', 'de', 'body.0.headline'],
      ])
      expect(audit.status).toBe('needs-attention')
    })

    it('treats an empty __i18n__ value as translated but empty: error when required', () => {
      const audit = auditStory(
        page([hero({ headline__i18n__de: '', subheadline__i18n__de: '' })]),
        options,
      )
      expect(rules(audit.issues)).toEqual([
        ['empty-translation', 'error', 'de', 'body.0.headline'],
        ['empty-translation', 'warning', 'de', 'body.0.subheadline'],
      ])
    })

    it('does not ask for a translation of an empty default value', () => {
      const audit = auditStory(
        page([hero({ subheadline: '', subheadline__i18n__de: undefined })]),
        options,
      )
      expect(audit.issues).toEqual([])
    })

    it('ignores fields that are not translatable', () => {
      const audit = auditStory(page([hero({ cta_link: link })]), options)
      expect(audit.issues.filter((i) => i.field === 'cta_link')).toEqual([])
    })
  })

  describe('SEO', () => {
    it('reports missing SEO fields per locale on the content type only', () => {
      const audit = auditStory(
        page([hero()], {
          seo_title: '',
          seo_title__i18n__de: '',
          seo_description: undefined,
          seo_description__i18n__de: undefined,
        }),
        options,
      )
      expect(rules(audit.issues)).toEqual([
        ['missing-seo-title', 'warning', 'en', 'seo_title'],
        ['missing-seo-title', 'warning', 'de', 'seo_title'],
        ['missing-meta-description', 'warning', 'en', 'seo_description'],
        ['missing-meta-description', 'warning', 'de', 'seo_description'],
      ])
    })

    it('counts an untranslated SEO title as present, because German pages show the English one', () => {
      const audit = auditStory(page([hero()], { seo_title__i18n__de: undefined }), options)
      expect(rules(audit.issues)).toEqual([['missing-translation', 'warning', 'de', 'seo_title']])
    })

    it('reports only empty-translation when German is switched on but empty', () => {
      const audit = auditStory(page([hero()], { seo_title__i18n__de: '' }), options)
      expect(rules(audit.issues)).toEqual([['empty-translation', 'warning', 'de', 'seo_title']])
    })
  })

  it('reports images without alt text', () => {
    const audit = auditStory(page([hero({ image: { ...image, alt: '' } })]), options)
    expect(rules(audit.issues)).toEqual([['missing-alt-text', 'warning', '*', 'body.0.image']])
  })

  it('reports empty rich text headings per translated locale', () => {
    const doc = (heading: string) => ({
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2 },
          content: heading ? [{ type: 'text', text: heading }] : [],
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'Body' }] },
      ],
    })
    const section = {
      _uid: 'rt-1',
      component: 'rich_text_section',
      content: doc(''),
      content__i18n__de: doc(''),
    }
    const audit = auditStory(page([hero(), section]), options)
    expect(rules(audit.issues)).toEqual([
      ['empty-heading', 'error', 'en', 'body.1.content'],
      ['empty-heading', 'error', 'de', 'body.1.content'],
    ])
  })

  describe('one h1 per page', () => {
    it('warns about a hero that is not the first block and about a second hero', () => {
      const text = {
        _uid: 'rt',
        component: 'rich_text_section',
        content: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }],
        },
      }
      const audit = auditStory(page([text, hero({ _uid: 'a' }), hero({ _uid: 'b' })]), options)
      const h1 = audit.issues.filter((i) => i.rule === 'extra-h1')
      expect(h1.map((i) => [i.blockUid, i.path])).toEqual([
        ['a', 'body.1'],
        ['b', 'body.2'],
      ])
    })

    it('warns about any hero in a content type that renders its own h1', () => {
      const story = {
        id: 2,
        name: 'Audi',
        full_slug: 'products/audi',
        content: { component: 'product', body: [hero()] },
      }
      const h1 = auditStory(story, options).issues.filter((i) => i.rule === 'extra-h1')
      expect(h1).toHaveLength(1)
      expect(h1[0]?.message).toContain('product already has a page heading')
    })
  })

  it('skips blocks whose component is not in the definitions', () => {
    const audit = auditStory(page([hero(), { component: 'removed_block', title: '' }]), options)
    expect(audit.issues).toEqual([])
  })
})
