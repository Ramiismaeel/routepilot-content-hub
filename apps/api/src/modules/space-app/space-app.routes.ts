import type { FastifyInstance, FastifyReply } from 'fastify'
import type { StaticAsset } from './assets.js'

/**
 * Only the Storyblok app may embed the Space App. Storyblok serves its UI
 * (and so the iframe parent) from this origin in every region.
 */
export const STORYBLOK_APP_ORIGIN = 'https://app.storyblok.com'

/**
 * Content Security Policy for the Space App document. The SPA is three files
 * from its own origin and talks only to /api on that origin, so everything
 * else can be refused. Vue sets styles through the CSSOM, which style-src
 * does not restrict, so no 'unsafe-inline' is needed.
 */
export const SPACE_APP_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  `frame-ancestors ${STORYBLOK_APP_ORIGIN}`,
].join('; ')

/** Vite puts a content hash in every file name under /assets/: safe to cache forever. */
const IMMUTABLE = 'public, max-age=31536000, s-maxage=31536000, immutable'

/**
 * Serves the built Space App from the API's own origin: one deployment, one
 * origin for the SPA and /api (first-party cookies, no CORS), and headers set
 * in code where tests can check them.
 */
export function spaceAppRoutes(assets: readonly StaticAsset[]) {
  return async (app: FastifyInstance) => {
    const index = assets.find((asset) => asset.path === '/index.html')

    for (const asset of assets) {
      const isDocument = asset === index
      const send = (_request: unknown, reply: FastifyReply) => {
        reply.type(asset.contentType)
        if (isDocument) {
          reply.header('content-security-policy', SPACE_APP_CSP)
          // Always revalidate: it names the current hashed bundle.
          reply.header('cache-control', 'no-cache')
        } else if (asset.path.startsWith('/assets/')) {
          reply.header('cache-control', IMMUTABLE)
        }
        return reply.send(asset.body)
      }
      // Static files are not rate limited: loading the app is three requests,
      // and hashed files are served from the CDN cache after the first hit.
      app.get(asset.path, { config: { rateLimit: false } }, send)
      if (isDocument) app.get('/', { config: { rateLimit: false } }, send)
    }
  }
}
