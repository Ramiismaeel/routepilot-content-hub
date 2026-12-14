import { DEFAULT_LOCALE, LOCALES, schema } from '@routepilot/content-model'
import type { AuditOptions, BlockDefinition, BlockDefinitions, FieldDefinition } from './types.js'

/** The subset of a Storyblok component schema the engine reads (also what MAPI `/components` returns). */
interface SchemaBlockLike {
  name: string
  is_root?: boolean
  fields?: readonly Partial<FieldDefinition>[] | Readonly<Record<string, Partial<FieldDefinition>>>
  schema?: Readonly<Record<string, Partial<FieldDefinition>>>
}

/**
 * Turns component definitions into the engine's lookup table.
 * Accepts both the @storyblok/schema shape (`fields` array) and the
 * Management API shape (`schema` object keyed by field name), so M7 can
 * audit against the components that are really in the space.
 */
export function blockDefinitionsFromSchema(blocks: Iterable<SchemaBlockLike>): BlockDefinitions {
  const map = new Map<string, BlockDefinition>()
  for (const block of blocks) {
    const raw = block.fields ?? block.schema ?? []
    const entries = Array.isArray(raw)
      ? (raw as Partial<FieldDefinition>[]).map((f) => [f.name ?? '', f] as const)
      : Object.entries(raw as Record<string, Partial<FieldDefinition>>)
    const fields: FieldDefinition[] = entries
      .filter(([name, f]) => name && f.type)
      .map(([name, f]) => ({
        name,
        type: f.type as string,
        ...(f.required ? { required: true } : {}),
        ...(f.translatable ? { translatable: true } : {}),
      }))
    map.set(block.name, { name: block.name, isContentType: Boolean(block.is_root), fields })
  }
  return map
}

/** RoutePilot's own content model, as defined in code (packages/content-model). */
export const routePilotDefinitions: BlockDefinitions = blockDefinitionsFromSchema(
  Object.values(schema.blocks) as SchemaBlockLike[],
)

export const routePilotAuditOptions: AuditOptions = {
  definitions: routePilotDefinitions,
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
}
