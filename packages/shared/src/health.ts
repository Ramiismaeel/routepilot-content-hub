import { z } from 'zod'
import { apiSuccessSchema } from './api-envelope.js'

export const healthSchema = z.object({
  status: z.literal('ok'),
  version: z.string(),
})
export type Health = z.infer<typeof healthSchema>

export const healthResponseSchema = apiSuccessSchema(healthSchema)

/**
 * Readiness: the API can serve requests that need its dependencies.
 * Only the session store is checked; Storyblok is not called (an outage
 * there is reported per request, and must not take the API "down").
 */
export const readinessSchema = z.object({
  status: z.literal('ready'),
  store: z.enum(['memory', 'redis']),
})
export type Readiness = z.infer<typeof readinessSchema>

export const readinessResponseSchema = apiSuccessSchema(readinessSchema)
