import { defineSchema } from '@storyblok/schema'
import type { BlockContent, Schema as InferSchema } from '@storyblok/schema'
import {
  cta,
  featureGrid,
  featureItem,
  hero,
  imageSection,
  navLink,
  richTextSection,
  statisticItem,
  statisticsSection,
  testimonial,
} from './blocks.js'
import { article, caseStudy, globalSettings, page, product } from './content-types.js'
import { contentTypesFolder, itemsFolder, sectionsFolder } from './folders.js'

/**
 * Single source of truth for the Storyblok block library.
 *
 *   pnpm --filter @routepilot/content-model schema:validate        (offline, runs in CI)
 *   pnpm --filter @routepilot/content-model schema:push:dry <id>   (shows the diff)
 *   pnpm --filter @routepilot/content-model schema:push <id>       (applies it)
 */
export const schema = defineSchema({
  blocks: {
    page,
    product,
    caseStudy,
    article,
    globalSettings,
    hero,
    featureGrid,
    featureItem,
    testimonial,
    cta,
    richTextSection,
    imageSection,
    statisticsSection,
    statisticItem,
    navLink,
  },
  folders: { contentTypesFolder, sectionsFolder, itemsFolder },
})

export type Schema = InferSchema<typeof schema>
export type AnyBlock = Schema['blocks']

/** Content of one block as delivered by the Content Delivery API, nested blocks typed too. */
type Content<TBlock extends AnyBlock> = BlockContent<TBlock, AnyBlock>

export type PageContent = Content<typeof page>
export type ProductContent = Content<typeof product>
export type CaseStudyContent = Content<typeof caseStudy>
export type ArticleContent = Content<typeof article>
export type GlobalSettingsContent = Content<typeof globalSettings>

export type HeroBlok = Content<typeof hero>
export type FeatureGridBlok = Content<typeof featureGrid>
export type FeatureItemBlok = Content<typeof featureItem>
export type TestimonialBlok = Content<typeof testimonial>
export type CtaBlok = Content<typeof cta>
export type RichTextSectionBlok = Content<typeof richTextSection>
export type ImageSectionBlok = Content<typeof imageSection>
export type StatisticsSectionBlok = Content<typeof statisticsSection>
export type StatisticItemBlok = Content<typeof statisticItem>
export type NavLinkBlok = Content<typeof navLink>
