import { z } from 'zod'
import { apiSuccessSchema } from './api-envelope.js'

export const healthSchema = z.object({
  status: z.literal('ok'),
  version: z.string(),
})
export type Health = z.infer<typeof healthSchema>

export const healthResponseSchema = apiSuccessSchema(healthSchema)
