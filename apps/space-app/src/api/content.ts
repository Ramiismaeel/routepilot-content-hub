import {
  contentAuditQuerySchema,
  contentAuditSchema,
  paginationMetaSchema,
  storyAuditDetailResponseSchema,
  apiSuccessSchema,
  type ContentAudit,
  type PaginationMeta,
  type StoryAuditDetail,
  type StoryStatusDto,
} from '@routepilot/shared'
import { getJson, type RequestOptions } from './client'

/** Filter values as the form holds them: empty string means "no filter". */
export interface AuditFilters {
  search: string
  locale: string
  status: StoryStatusDto | ''
}

export interface AuditPage {
  page: number
  perPage: number
}

/**
 * Builds the GET /api/content-audit URL with the same Zod schema the API
 * validates with, so the client cannot send a query the server rejects
 * (empty search, bad locale format, perPage over 100) without failing here first.
 */
export function contentAuditUrl(filters: AuditFilters, page: AuditPage): string {
  const query = contentAuditQuerySchema.parse({
    page: page.page,
    perPage: page.perPage,
    search: filters.search.trim() || undefined,
    locale: filters.locale || undefined,
    status: filters.status || undefined,
  })
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value))
  }
  return `/api/content-audit?${params.toString()}`
}

// The list endpoint always sends pagination meta; the dashboard relies on it.
const contentAuditPageSchema = apiSuccessSchema(contentAuditSchema).extend({
  meta: paginationMetaSchema,
})

export async function fetchContentAudit(
  filters: AuditFilters,
  page: AuditPage,
  options?: RequestOptions,
): Promise<{ audit: ContentAudit; meta: PaginationMeta }> {
  const body = await getJson(contentAuditUrl(filters, page), contentAuditPageSchema, options)
  return { audit: body.data, meta: body.meta }
}

export async function fetchStoryAudit(
  storyId: number,
  options?: RequestOptions,
): Promise<StoryAuditDetail> {
  if (!Number.isSafeInteger(storyId) || storyId < 1) throw new RangeError('Invalid story id')
  const body = await getJson(
    `/api/content-audit/${storyId}`,
    storyAuditDetailResponseSchema,
    options,
  )
  return body.data
}
