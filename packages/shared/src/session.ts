import { z } from 'zod'
import { apiSuccessSchema } from './api-envelope.js'

/**
 * Who is signed in and for which Storyblok space. Filled from the OAuth
 * callback in M6. Never contains tokens: they stay in the server-side session.
 */
export const sessionInfoSchema = z.object({
  user: z.object({ id: z.number().int().positive(), name: z.string() }),
  space: z.object({ id: z.number().int().positive(), name: z.string() }),
})
export type SessionInfo = z.infer<typeof sessionInfoSchema>

export const sessionResponseSchema = apiSuccessSchema(sessionInfoSchema)
