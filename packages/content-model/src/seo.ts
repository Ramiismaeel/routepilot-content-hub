import { defineField } from '@storyblok/schema'

/**
 * SEO fields shared by every routable content type (page, product, case study, article).
 *
 * Plain fields in an "SEO" tab instead of a SEO app/plugin field:
 * - works on every plan, no app installation,
 * - each value is individually translatable,
 * - the quality engine (M4) can audit them without knowing a plugin's data shape.
 *
 * Length limits are soft guidance for editors (Google truncates around these
 * lengths); they are not hard SEO rules.
 */
export const seoFields = [
  defineField('seo_tab', {
    type: 'tab',
    display_name: 'SEO',
    keys: ['seo_title', 'seo_description', 'og_image', 'noindex'],
  }),
  defineField('seo_title', {
    type: 'text',
    display_name: 'SEO title',
    description: 'Shown in search results and browser tabs. Aim for 30-60 characters.',
    translatable: true,
    max_length: 70,
  }),
  defineField('seo_description', {
    type: 'textarea',
    display_name: 'Meta description',
    description: 'Search result snippet. Aim for 70-160 characters.',
    translatable: true,
    max_length: 170,
  }),
  defineField('og_image', {
    type: 'asset',
    display_name: 'Social sharing image',
    description: '1200x630 recommended. Falls back to the global default image.',
    filetypes: ['images'],
  }),
  defineField('noindex', {
    type: 'boolean',
    display_name: 'Hide from search engines',
    default_value: false,
  }),
] as const
