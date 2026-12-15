import type { FastifyInstance } from 'fastify'
import {
  contentAuditQuerySchema,
  paginationMeta,
  storyIdParamsSchema,
  type ApiSuccess,
  type ContentAudit,
  type StoryAuditDetail,
} from '@routepilot/shared'
import type { ManagementApi, MapiAccess } from '../../adapters/storyblok-mapi/client.js'
import { requireAuth } from '../../plugins/auth.js'
import type { ManagementApiAccess } from '../auth/management-api-access.js'
import type { ContentAuditService } from './content-audit.service.js'

export interface ContentAuditRoutesOptions {
  access: ManagementApiAccess
  managementApi: (access: MapiAccess) => ManagementApi
  audit: ContentAuditService
  /** Per-session limit for the space-wide audit, below the global one. */
  auditRequestsPerMinute: number
}

export function contentAuditRoutes(options: ContentAuditRoutesOptions) {
  const { access, managementApi, audit } = options

  return async (app: FastifyInstance) => {
    /**
     * GET /api/content-audit?locale&status&contentType&search&page&perPage
     * Audits every story of the session's space (cached per story version)
     * and returns the space-wide summary plus the filtered, paginated list.
     *
     * Stricter rate limit: a cold audit costs one Management API request per
     * story, and the MAPI budget is shared by everyone in the space.
     */
    app.get(
      '/api/content-audit',
      {
        preHandler: requireAuth,
        config: { rateLimit: { max: options.auditRequestsPerMinute, timeWindow: '1 minute' } },
      },
      async (request): Promise<ApiSuccess<ContentAudit>> => {
        const query = contentAuditQuerySchema.parse(request.query)
        audit.assertKnownLocale(query.locale)
        const mapiAccess = await access.forRequest(request)
        const space = await audit.auditSpace(managementApi(mapiAccess), mapiAccess.spaceId)
        const { data, total } = audit.report(space, query)
        return { data, meta: paginationMeta(query, total) }
      },
    )

    /**
     * GET /api/content-audit/:storyId
     * Full validation result for one story, always from fresh content
     * (one MAPI request). A story of another space is a 404 from Storyblok,
     * because the space id in the MAPI path comes from the session.
     */
    app.get(
      '/api/content-audit/:storyId',
      { preHandler: requireAuth },
      async (request): Promise<ApiSuccess<StoryAuditDetail>> => {
        const { storyId } = storyIdParamsSchema.parse(request.params)
        const mapiAccess = await access.forRequest(request)
        return {
          data: await audit.auditOne(managementApi(mapiAccess), mapiAccess.spaceId, storyId),
        }
      },
    )
  }
}
