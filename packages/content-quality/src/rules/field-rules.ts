import { countEmptyHeadings } from '../richtext.js'
import { translationState } from '../translation.js'
import type { AuditOptions, BlockContent, FieldDefinition, Issue } from '../types.js'
import { isEmptyValue, storedValue } from '../values.js'

export interface FieldContext {
  block: BlockContent
  field: FieldDefinition
  path: string
  /** True for the story's root block (the content type). */
  isRoot: boolean
  options: AuditOptions
}

type FieldRule = (ctx: FieldContext) => Issue[]

const otherLocales = ({ locales, defaultLocale }: AuditOptions) =>
  locales.filter((locale) => locale !== defaultLocale)

function issue(
  ctx: FieldContext,
  rest: Pick<Issue, 'rule' | 'severity' | 'message'> & { locale?: string },
): Issue {
  return {
    ...rest,
    component: ctx.block.component,
    ...(ctx.block._uid ? { blockUid: ctx.block._uid } : {}),
    field: ctx.field.name,
    path: ctx.path,
  }
}

/** Required fields must have a value in the default language. */
const required: FieldRule = (ctx) => {
  const { field, block, options } = ctx
  if (!field.required) return []
  const value = storedValue(block, field.name, options.defaultLocale, options.defaultLocale)
  if (!isEmptyValue(value, field.type)) return []
  const isImage = field.type === 'asset' || field.type === 'multiasset'
  return [
    issue(ctx, {
      rule: isImage ? 'missing-image' : 'missing-required-field',
      severity: 'error',
      ...(field.translatable ? { locale: options.defaultLocale } : {}),
      message: isImage
        ? `Required image "${field.name}" is missing`
        : `Required field "${field.name}" is empty`,
    }),
  ]
}

/**
 * For every other locale: not translated (falls back to the default text) is a
 * warning; switched on but left empty is an error for required fields, because
 * the page then shows nothing where the default language has content.
 */
const translations: FieldRule = (ctx) => {
  const { field, block, options } = ctx
  if (!field.translatable) return []
  const source = storedValue(block, field.name, options.defaultLocale, options.defaultLocale)
  if (isEmptyValue(source, field.type)) return []
  return otherLocales(options).flatMap((locale) => {
    const state = translationState(block, field.name, field.type, locale)
    if (state === 'translated') return []
    if (state === 'not-translated') {
      return [
        issue(ctx, {
          rule: 'missing-translation',
          severity: 'warning',
          locale,
          message: `"${field.name}" is not translated to ${locale} and shows the ${options.defaultLocale} text`,
        }),
      ]
    }
    return [
      issue(ctx, {
        rule: 'empty-translation',
        severity: field.required ? 'error' : 'warning',
        locale,
        message: `"${field.name}" is switched to ${locale} but empty`,
      }),
    ]
  })
}

const SEO_FIELDS: Record<
  string,
  { rule: 'missing-seo-title' | 'missing-meta-description'; label: string }
> = {
  seo_title: { rule: 'missing-seo-title', label: 'SEO title' },
  seo_description: { rule: 'missing-meta-description', label: 'Meta description' },
}

/**
 * SEO fields are optional in the schema (the site falls back to the visible title),
 * but every page should have its own. Checked per locale on what the page would show:
 * an untranslated field still has the default text (reported as missing-translation).
 */
const seo: FieldRule = (ctx) => {
  const seoField = SEO_FIELDS[ctx.field.name]
  if (!ctx.isRoot || !seoField) return []
  const { block, field, options } = ctx
  const defaultEmpty = isEmptyValue(block[field.name], field.type)
  return options.locales.flatMap((locale) => {
    if (locale !== options.defaultLocale) {
      const state = translationState(block, field.name, field.type, locale)
      if (state === 'translated') return []
      // Switched on but empty while the default has text: already an empty-translation issue.
      if (state === 'translated-empty' && !defaultEmpty) return []
      // Not translated: the page shows the default text, so it is only missing if that is.
      if (state === 'not-translated' && !defaultEmpty) return []
    } else if (!defaultEmpty) {
      return []
    }
    return [
      issue(ctx, {
        rule: seoField.rule,
        severity: 'warning',
        locale,
        message: `${seoField.label} is missing (${locale})`,
      }),
    ]
  })
}

/** Images without alt text are invisible to screen readers and search engines. */
const altText: FieldRule = (ctx) => {
  const { field, block } = ctx
  if (field.type !== 'asset' && field.type !== 'multiasset') return []
  const value = block[field.name]
  const assets = (Array.isArray(value) ? value : [value]) as {
    filename?: string
    alt?: string | null
  }[]
  return assets
    .filter((asset) => asset?.filename && !asset.alt?.trim())
    .map(() =>
      issue(ctx, {
        rule: 'missing-alt-text',
        severity: 'warning',
        message: `Image "${field.name}" has no alt text`,
      }),
    )
}

/** Rich text headings without text render as empty <h2>/<h3> elements. */
const emptyHeadings: FieldRule = (ctx) => {
  const { field, block, options } = ctx
  if (field.type !== 'richtext') return []
  const locales = field.translatable ? options.locales : [options.defaultLocale]
  return locales.flatMap((locale) => {
    const isDefault = locale === options.defaultLocale
    if (!isDefault && translationState(block, field.name, field.type, locale) !== 'translated') {
      return [] // the default document is shown and checked once
    }
    const count = countEmptyHeadings(storedValue(block, field.name, locale, options.defaultLocale))
    if (count === 0) return []
    return [
      issue(ctx, {
        rule: 'empty-heading',
        severity: 'error',
        ...(field.translatable ? { locale } : {}),
        message: `"${field.name}" contains ${count} empty heading${count === 1 ? '' : 's'}`,
      }),
    ]
  })
}

export const fieldRules: readonly FieldRule[] = [
  required,
  translations,
  seo,
  altText,
  emptyHeadings,
]
