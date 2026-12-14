export * from './locales.js'
export * from './schema.js'
export { contentTypes } from './content-types.js'
export { sectionBlocks } from './blocks.js'

// Field value shapes, re-exported so apps depend on this package only, not on @storyblok/schema.
export type { AssetFieldValue, MultilinkFieldValue, RichTextFieldValue } from '@storyblok/schema'
