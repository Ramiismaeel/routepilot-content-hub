import type { SbBlokData } from '@storyblok/vue'

/** Content of a story whose content type is only known at runtime (catch-all route). */
export type StoryContent = { _uid: string; component: string } & Record<string, unknown>

/**
 * Our block types come from the schema and are stricter than the SDK's
 * `SbBlokData` (optional fields may be `null`, which SbBlokData's index
 * signature does not allow). This is the single, deliberate cast point
 * between the two; every component keeps its precise prop type.
 */
export function asBlok(blok: { _uid: string; component: string }): SbBlokData {
  return blok as unknown as SbBlokData
}
