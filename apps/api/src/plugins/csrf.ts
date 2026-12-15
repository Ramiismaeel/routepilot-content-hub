import type { FastifyRequest } from 'fastify'
import { CSRF_HEADER, CSRF_HEADER_VALUE } from '@routepilot/shared'
import { AppError } from '../errors/app-error.js'

/**
 * preHandler for state-changing routes. Our cookie is SameSite=None (it must
 * work inside Storyblok's iframe), so the browser attaches it to requests
 * started by any site, including a hidden form on an attacker's page. Such a
 * form cannot add a custom header, and a cross-origin fetch with one is
 * stopped by the CORS preflight that this API never answers with an allow.
 */
export async function requireCsrfHeader(request: FastifyRequest): Promise<void> {
  if (request.headers[CSRF_HEADER] !== CSRF_HEADER_VALUE) {
    throw new AppError('FORBIDDEN', `Missing ${CSRF_HEADER} header`)
  }
}
