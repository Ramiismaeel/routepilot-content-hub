import { defineBlock, defineField } from '@storyblok/schema'
import { itemsFolder, sectionsFolder } from './folders.js'

/* ------------------------------------------------------------------ *
 * Items: small blocks that only exist inside one parent section.
 * Storyblok has no "repeater" field, so a list of structured entries
 * is modelled as a `bloks` field restricted to one item block.
 * ------------------------------------------------------------------ */

export const featureItem = defineBlock({
  name: 'feature_item',
  display_name: 'Feature item',
  folder: itemsFolder,
  fields: [
    defineField('icon', { type: 'asset', filetypes: ['images'] }),
    defineField('title', { type: 'text', required: true, translatable: true, max_length: 60 }),
    defineField('description', { type: 'textarea', translatable: true, max_length: 240 }),
    defineField('link', { type: 'multilink', display_name: 'Optional link' }),
  ],
})

export const statisticItem = defineBlock({
  name: 'statistic_item',
  display_name: 'Statistic item',
  folder: itemsFolder,
  fields: [
    // Translatable on purpose: number formatting differs per locale ("1,200" vs "1.200").
    defineField('value', { type: 'text', required: true, translatable: true, max_length: 12 }),
    defineField('label', { type: 'text', required: true, translatable: true, max_length: 60 }),
  ],
})

export const navLink = defineBlock({
  name: 'nav_link',
  display_name: 'Navigation link',
  folder: itemsFolder,
  fields: [
    defineField('label', { type: 'text', required: true, translatable: true, max_length: 40 }),
    defineField('link', { type: 'multilink', required: true }),
  ],
})

/* ------------------------------------------------------------------ *
 * Sections: the building blocks editors stack inside a page body.
 * ------------------------------------------------------------------ */

export const hero = defineBlock({
  name: 'hero',
  display_name: 'Hero',
  folder: sectionsFolder,
  fields: [
    defineField('headline', { type: 'text', required: true, translatable: true, max_length: 90 }),
    defineField('subheadline', { type: 'textarea', translatable: true, max_length: 240 }),
    defineField('image', { type: 'asset', required: true, filetypes: ['images'] }),
    defineField('cta_label', { type: 'text', translatable: true, max_length: 30 }),
    defineField('cta_link', { type: 'multilink' }),
    defineField('layout', {
      type: 'option',
      default_value: 'image_right',
      options: [
        { name: 'Image right', value: 'image_right' },
        { name: 'Background image', value: 'image_background' },
      ],
    }),
  ],
})

export const featureGrid = defineBlock({
  name: 'feature_grid',
  display_name: 'Feature grid',
  folder: sectionsFolder,
  fields: [
    defineField('headline', { type: 'text', translatable: true, max_length: 90 }),
    defineField('intro', { type: 'textarea', translatable: true, max_length: 300 }),
    defineField('items', {
      type: 'bloks',
      required: true,
      allow: [featureItem],
      minimum: 1,
      maximum: 12,
    }),
    defineField('columns', {
      type: 'option',
      default_value: '3',
      options: [
        { name: '2 columns', value: '2' },
        { name: '3 columns', value: '3' },
        { name: '4 columns', value: '4' },
      ],
    }),
  ],
})

export const testimonial = defineBlock({
  name: 'testimonial',
  display_name: 'Testimonial',
  folder: sectionsFolder,
  fields: [
    defineField('quote', { type: 'textarea', required: true, translatable: true, max_length: 400 }),
    // Person and company names are not translated.
    defineField('author_name', { type: 'text', required: true, max_length: 60 }),
    defineField('author_role', { type: 'text', translatable: true, max_length: 80 }),
    defineField('company', { type: 'text', max_length: 60 }),
    defineField('avatar', { type: 'asset', filetypes: ['images'] }),
  ],
})

export const cta = defineBlock({
  name: 'cta',
  display_name: 'Call to action',
  folder: sectionsFolder,
  fields: [
    defineField('headline', { type: 'text', required: true, translatable: true, max_length: 90 }),
    defineField('text', { type: 'textarea', translatable: true, max_length: 240 }),
    defineField('button_label', {
      type: 'text',
      required: true,
      translatable: true,
      max_length: 30,
    }),
    defineField('button_link', { type: 'multilink', required: true }),
    defineField('variant', {
      type: 'option',
      default_value: 'primary',
      options: [
        { name: 'Primary (brand colour)', value: 'primary' },
        { name: 'Subtle (light background)', value: 'subtle' },
      ],
    }),
  ],
})

export const richTextSection = defineBlock({
  name: 'rich_text_section',
  display_name: 'Rich text section',
  folder: sectionsFolder,
  fields: [
    defineField('headline', { type: 'text', translatable: true, max_length: 90 }),
    defineField('content', { type: 'richtext', required: true, translatable: true }),
  ],
})

export const imageSection = defineBlock({
  name: 'image_section',
  display_name: 'Image section',
  folder: sectionsFolder,
  fields: [
    // Alt text lives on the asset itself (asset.alt), set in the asset field's
    // edit dialog. Storyblok cannot make it required; the quality engine flags it.
    defineField('image', { type: 'asset', required: true, filetypes: ['images'] }),
    defineField('caption', { type: 'text', translatable: true, max_length: 160 }),
    defineField('width', {
      type: 'option',
      default_value: 'contained',
      options: [
        { name: 'Contained', value: 'contained' },
        { name: 'Full width', value: 'full' },
      ],
    }),
  ],
})

export const statisticsSection = defineBlock({
  name: 'statistics_section',
  display_name: 'Statistics section',
  folder: sectionsFolder,
  fields: [
    defineField('headline', { type: 'text', translatable: true, max_length: 90 }),
    defineField('stats', {
      type: 'bloks',
      required: true,
      allow: [statisticItem],
      minimum: 1,
      maximum: 6,
    }),
  ],
})

/** Sections allowed in every `body` field. One list, so all content types stay consistent. */
export const sectionBlocks = [
  hero,
  featureGrid,
  testimonial,
  cta,
  richTextSection,
  imageSection,
  statisticsSection,
] as const
