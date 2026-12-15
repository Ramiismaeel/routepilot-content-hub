/** One file of the built Space App, served by the API in deployed environments. */
export interface StaticAsset {
  /** URL path, e.g. /index.html or /assets/index-BR8z_ZrY.js */
  path: string
  contentType: string
  body: Buffer
}

/**
 * The built Space App.
 *
 * This source returns nothing: in development Vite serves the app (and
 * proxies /api), and tests pass their own assets. `scripts/build.mjs
 * --with-space-app` replaces this module at bundle time with one that
 * contains apps/space-app/dist, so the deployed API and the deployed Space
 * App are always the same commit (see docs/deployment.md).
 */
export function spaceAppAssets(): StaticAsset[] {
  return []
}
