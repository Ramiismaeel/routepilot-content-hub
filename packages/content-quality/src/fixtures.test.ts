/**
 * Real Management API responses from the RoutePilot space (personal data and
 * preview tokens removed). They pin down how Storyblok stores field-level
 * translations, which the rules depend on:
 *
 *   headline__i18n__de: "Home Seite"  translate toggle on, filled in
 *   subheadline__i18n__de: ""         translate toggle on, left empty
 *   (no cta_label__i18n__de key)      translate toggle off: falls back to English
 */
import { describe, expect, it } from 'vitest'
import home from './__fixtures__/home.mapi.json'
import settings from './__fixtures__/settings.mapi.json'
import {
  auditStory,
  routePilotAuditOptions as options,
  summarize,
  translationState,
} from './index.js'
import type { BlockContent, Issue } from './index.js'

const rules = (issues: Issue[]) => issues.map((i) => [i.rule, i.severity, i.locale ?? '*', i.path])

describe('Management API fixtures', () => {
  const hero = home.story.content.body[0] as BlockContent

  it('stores the three translation states the engine distinguishes', () => {
    expect(translationState(hero, 'headline', 'text', 'de')).toBe('translated')
    expect(translationState(hero, 'subheadline', 'textarea', 'de')).toBe('translated-empty')
    expect(translationState(hero, 'cta_label', 'text', 'de')).toBe('not-translated')
  })

  it('audits the home page', () => {
    const audit = auditStory(home.story, options)
    expect(audit).toMatchObject({
      storyId: 251821548254975,
      fullSlug: 'home',
      contentType: 'page',
      status: 'needs-attention',
      counts: { error: 0, warning: 5 },
    })
    expect(rules(audit.issues)).toEqual([
      ['missing-alt-text', 'warning', '*', 'body.0.image'],
      ['missing-seo-title', 'warning', 'en', 'seo_title'],
      ['missing-seo-title', 'warning', 'de', 'seo_title'],
      ['missing-meta-description', 'warning', 'en', 'seo_description'],
      ['missing-meta-description', 'warning', 'de', 'seo_description'],
    ])
  })

  it('audits global settings: navigation labels are not translated', () => {
    const audit = auditStory(settings.story, options)
    expect(rules(audit.issues)).toEqual([
      ['missing-translation', 'warning', 'de', 'main_navigation.0.label'],
      ['missing-translation', 'warning', 'de', 'main_navigation.1.label'],
      ['missing-translation', 'warning', 'de', 'main_navigation.2.label'],
    ])
  })

  it('summarises both stories', () => {
    const summary = summarize(
      [auditStory(home.story, options), auditStory(settings.story, options)],
      options.locales,
    )
    expect(summary).toEqual({
      totalStories: 2,
      byStatus: { ok: 0, 'needs-attention': 2, incomplete: 0 },
      byRule: {
        'missing-alt-text': 1,
        'missing-seo-title': 2,
        'missing-meta-description': 2,
        'missing-translation': 3,
      },
      // Only the home page has SEO fields; its two SEO issues per rule are en + de.
      storiesByRule: {
        'missing-alt-text': 1,
        'missing-seo-title': 1,
        'missing-meta-description': 1,
        'missing-translation': 1,
      },
      byLocale: { en: 3, de: 6 },
    })
  })
})
