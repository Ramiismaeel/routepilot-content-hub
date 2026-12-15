import { z } from 'zod'

/**
 * Every API response uses one of two shapes:
 *   success: { data, meta? }
 *   failure: { error: { code, message, requestId, details? } }
 *
 * The schemas live here so the API (producer) and the Space App (consumer)
 * validate against the same definition.
 */

export const errorCodeSchema = z.enum([
  'BAD_REQUEST',
  'VALIDATION_ERROR',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'RATE_LIMITED',
  'UPSTREAM_ERROR',
  'SERVICE_UNAVAILABLE',
  'INTERNAL_ERROR',
])
export type ErrorCode = z.infer<typeof errorCodeSchema>

export const apiErrorSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string(),
    requestId: z.string(),
    details: z.unknown().optional(),
  }),
})
export type ApiError = z.infer<typeof apiErrorSchema>

export const paginationMetaSchema = z.object({
  page: z.number().int().positive(),
  perPage: z.number().int().positive(),
  total: z.number().int().nonnegative(),
})
export type PaginationMeta = z.infer<typeof paginationMetaSchema>

/** Builds the success envelope schema for a given payload schema. */
export function apiSuccessSchema<T extends z.ZodType>(data: T) {
  return z.object({
    data,
    meta: paginationMetaSchema.optional(),
  })
}
export type ApiSuccess<T> = { data: T; meta?: PaginationMeta }
