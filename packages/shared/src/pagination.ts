import { z } from 'zod'
import type { PaginationMeta } from './api-envelope.js'

export const MAX_PER_PAGE = 100

/**
 * Query parameters of every paginated endpoint. Query strings are always
 * strings, so the numbers are coerced; out-of-range values are rejected
 * (400) instead of silently clamped, so a client bug shows up immediately.
 */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(MAX_PER_PAGE).default(25),
})
export type PaginationQuery = z.infer<typeof paginationQuerySchema>

export function paginationMeta({ page, perPage }: PaginationQuery, total: number): PaginationMeta {
  return { page, perPage, total }
}
