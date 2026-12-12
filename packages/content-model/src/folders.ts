import { defineFolder } from '@storyblok/schema'

/**
 * Block library folders (shown as component groups to editors).
 * Purely organisational: they make the "add block" menu readable.
 */
export const contentTypesFolder = defineFolder({ name: 'Content types' })
export const sectionsFolder = defineFolder({ name: 'Sections' })
export const itemsFolder = defineFolder({ name: 'Items' })
