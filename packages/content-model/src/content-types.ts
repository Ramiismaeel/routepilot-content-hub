import { defineBlock, defineField } from '@storyblok/schema'
import { featureItem, navLink, sectionBlocks } from './blocks.js'
import { contentTypesFolder } from './folders.js'
import { seoFields } from './seo.js'

/**
 * Content types (root blocks): each Storyblok story is exactly one of these.
 * `is_nestable: false` keeps them out of every "add block" menu.
 */

export const page = defineBlock({
  name: 'page',
  display_name: 'Page',
  is_root: true,
  is_nestable: false,
  folder: contentTypesFolder,
  fields: [defineField('body', { type: 'bloks', allow: [...sectionBlocks] }), ...seoFields],
})

export const product = defineBlock({
  name: 'product',
  display_name: 'Product',
  is_root: true,
  is_nestable: false,
  folder: contentTypesFolder,
  fields: [
    defineField('name', { type: 'text', required: true, translatable: true, max_length: 60 }),
    defineField('tagline', { type: 'text', translatable: true, max_length: 120 }),
    defineField('summary', {
      type: 'textarea',
      required: true,
      translatable: true,
      max_length: 300,
      description: 'Used on product cards and as the fallback meta description.',
    }),
    defineField('image', { type: 'asset', required: true, filetypes: ['images'] }),
    defineField('category', {
      type: 'option',
      required: true,
      options: [
        { name: 'Route optimisation', value: 'route_optimisation' },
        { name: 'Fleet management', value: 'fleet_management' },
        { name: 'Warehouse', value: 'warehouse' },
        { name: 'Analytics', value: 'analytics' },
      ],
    }),
    defineField('key_features', { type: 'bloks', allow: [featureItem], maximum: 8 }),
    defineField('body', { type: 'bloks', allow: [...sectionBlocks] }),
    ...seoFields,
  ],
})

export const caseStudy = defineBlock({
  name: 'case_study',
  display_name: 'Case study',
  is_root: true,
  is_nestable: false,
  folder: contentTypesFolder,
  fields: [
    defineField('title', { type: 'text', required: true, translatable: true, max_length: 90 }),
    defineField('client_name', { type: 'text', required: true, max_length: 60 }),
    defineField('client_logo', { type: 'asset', filetypes: ['images'] }),
    defineField('country', {
      type: 'option',
      required: true,
      options: [
        { name: 'Germany', value: 'de' },
        { name: 'France', value: 'fr' },
        { name: 'United Kingdom', value: 'uk' },
      ],
    }),
    defineField('summary', {
      type: 'textarea',
      required: true,
      translatable: true,
      max_length: 300,
    }),
    defineField('cover_image', { type: 'asset', required: true, filetypes: ['images'] }),
    // A reference, not a copy: product name changes show up in every case study.
    defineField('products', {
      type: 'options',
      display_name: 'Products used',
      source: 'internal_stories',
      filter_content_type: ['product'],
      is_reference_type: true,
      max_options: 4,
    }),
    defineField('body', { type: 'bloks', allow: [...sectionBlocks] }),
    ...seoFields,
  ],
})

export const article = defineBlock({
  name: 'article',
  display_name: 'Article',
  is_root: true,
  is_nestable: false,
  folder: contentTypesFolder,
  fields: [
    defineField('title', { type: 'text', required: true, translatable: true, max_length: 90 }),
    defineField('excerpt', {
      type: 'textarea',
      required: true,
      translatable: true,
      max_length: 240,
    }),
    defineField('cover_image', { type: 'asset', required: true, filetypes: ['images'] }),
    defineField('author_name', { type: 'text', required: true, max_length: 60 }),
    defineField('published_date', { type: 'datetime', required: true }),
    // Articles are long-form text, so a single rich text field instead of sections.
    defineField('content', { type: 'richtext', required: true, translatable: true }),
    defineField('related_articles', {
      type: 'options',
      source: 'internal_stories',
      filter_content_type: ['article'],
      is_reference_type: true,
      max_options: 3,
    }),
    ...seoFields,
  ],
})

/**
 * One story at `global/settings`. Header, footer and fallbacks live here, so
 * editors change the navigation once instead of on every page.
 * Not routable: no SEO fields, and the website never renders it as a page.
 */
export const globalSettings = defineBlock({
  name: 'global_settings',
  display_name: 'Global settings',
  is_root: true,
  is_nestable: false,
  folder: contentTypesFolder,
  fields: [
    defineField('site_name', { type: 'text', required: true, max_length: 40 }),
    defineField('main_navigation', { type: 'bloks', allow: [navLink], maximum: 7 }),
    defineField('footer_navigation', { type: 'bloks', allow: [navLink], maximum: 12 }),
    defineField('footer_text', { type: 'textarea', translatable: true, max_length: 300 }),
    defineField('contact_email', {
      type: 'text',
      required: true,
      regex: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$',
    }),
    defineField('contact_phone', { type: 'text', max_length: 30 }),
    defineField('default_og_image', {
      type: 'asset',
      display_name: 'Default social sharing image',
      filetypes: ['images'],
    }),
  ],
})

export const contentTypes = [page, product, caseStudy, article, globalSettings] as const
