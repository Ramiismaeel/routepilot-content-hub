import { z } from 'zod'
import { apiSuccessSchema } from './api-envelope.js'

/**
 * Who is signed in and for which Storyblok space, as returned by
 * GET /api/session. Filled from Storyblok's user_info at login.
 * Never contains tokens: they stay in the server-side session.
 */
export const sessionInfoSchema = z.object({
  user: z.object({ id: z.number().int().positive(), name: z.string() }),
  space: z.object({ id: z.number().int().positive(), name: z.string() }),
  // Storyblok role names in this space, e.g. ["admin"]. Informational only.
  roles: z.array(z.string()),
})
export type SessionInfo = z.infer<typeof sessionInfoSchema>

export const sessionResponseSchema = apiSuccessSchema(sessionInfoSchema)
