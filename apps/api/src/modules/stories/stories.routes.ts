import type { FastifyInstance } from 'fastify'
import {
  paginationMeta,
  storiesQuerySchema,
  type ApiSuccess,
  type StorySummary,
} from '@routepilot/shared'
import type {
  ManagementApi,
  MapiAccess,
  MapiStoryListItem,
} from '../../adapters/storyblok-mapi/client.js'
import { requireAuth } from '../../plugins/auth.js'
import type { ManagementApiAccess } from '../auth/management-api-access.js'

export interface StoriesRoutesOptions {
  access: ManagementApiAccess
  managementApi: (access: MapiAccess) => ManagementApi
}

/**
 * GET /api/stories?page&perPage&search
 * A paginated story list for the signed-in editor's space, straight from the
 * Management API (one MAPI request per call). Folders are excluded.
 * The space is never a parameter: it comes from the session.
 */
export function storiesRoutes({ access, managementApi }: StoriesRoutesOptions) {
  return async (app: FastifyInstance) => {
    app.get(
      '/api/stories',
      { preHandler: requireAuth },
      async (request): Promise<ApiSuccess<StorySummary[]>> => {
        const query = storiesQuerySchema.parse(request.query)
        const api = managementApi(await access.forRequest(request))
        const page = await api.listStories(query)
        return {
          data: page.stories.map(toStorySummary),
          meta: paginationMeta(query, page.total),
        }
      },
    )
  }
}

export function toStorySummary(story: MapiStoryListItem): StorySummary {
  return {
    id: story.id,
    name: story.name,
    fullSlug: story.full_slug,
    contentType: story.content_type ?? null,
    published: story.published,
    unpublishedChanges: story.unpublished_changes ?? false,
    updatedAt: story.updated_at,
  }
}
