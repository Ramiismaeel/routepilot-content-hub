# Deployment (M9a)

How RoutePilot Content Hub runs in production: three Vercel projects, one Redis database, deploys from GitHub Actions after CI passes.

> Status (2026-12-15): the configuration below is built and checked locally (`vercel build` with CLI 69.2.0 for the editorial and web projects, the bundle run with Node, the Space App loaded under its CSP in a Storyblok-origin iframe in Chromium). **Not yet deployed**: that needs Rami's Vercel, Upstash and GitHub settings (sections 4 to 6). Storyblok OAuth inside the real Storyblok UI still needs plugin access (see `oauth-flow.md`, section 9).

---

## 1. Topology

```mermaid
flowchart LR
  subgraph GitHub
    PR[Pull request / push] --> CI[CI workflow:<br/>lint, format, typecheck,<br/>tests with Redis, build]
    CI -->|success on main| DEP[Deploy workflow]
  end
  DEP -->|vercel build + deploy --prebuilt| WEB[Vercel: routepilot-web<br/>apps/web, published, ISR]
  DEP --> PREV[Vercel: routepilot-web-preview<br/>apps/web, drafts + Bridge]
  DEP --> ED[Vercel: routepilot-editorial<br/>apps/api: Fastify function<br/>serving /api and the Space App]
  ED --> REDIS[(Upstash Redis<br/>sessions, OAuth tx, locks)]
  ED --> SB[Storyblok OAuth +<br/>Management API]
  WEB --> CDA[Storyblok Content<br/>Delivery API]
  PREV --> CDA
  SBUI[Storyblok UI<br/>app.storyblok.com] -. iframe .-> ED
  SBUI -. Visual Editor iframe .-> PREV
```

| Vercel project           | Root directory | What it serves                                              | Build                                                   |
| ------------------------ | -------------- | ----------------------------------------------------------- | ------------------------------------------------------- |
| `routepilot-web`         | `apps/web`     | Public site, `published` content, ISR 300 s                 | Nuxt (Vercel preset, detected)                          |
| `routepilot-web-preview` | `apps/web`     | Same app with `NUXT_PUBLIC_IS_PREVIEW=true`: drafts, Bridge | Nuxt; a separate project because the flag is build-time |
| `routepilot-editorial`   | `apps/api`     | `/api/*` and the Space App at `/` (one origin)              | `pnpm run build:vercel`: Space App build + API bundle   |

---

## 2. Decisions and what was verified

### One editorial project instead of "static Space App + rewrite to the API"

The architecture (Part 1, section 9) proposed two projects joined by a rewrite and marked it "to verify". M9a replaced it with one project in which Fastify also serves the three files of the built Space App. Reasons:

- **One deploy = one version.** The Space App and the API share the Zod contract in `packages/shared`. Two projects can be live at different commits for a while (or after a one-sided rollback); one project cannot.
- **No proxy hop.** A rewrite to another deployment is a reverse proxy: the client IP the API sees (rate limiting before login) and cookie behaviour through it would have needed live verification. With one origin, cookies are first-party and nothing is proxied.
- **Headers in code.** The Space App's CSP (`frame-ancestors https://app.storyblok.com`) is set in `apps/api/src/modules/space-app/space-app.routes.ts` and checked by tests, not kept in a separate `vercel.json`.
- **Cost of the choice:** the three static files are served by the function instead of Vercel's static CDN. Hashed files carry `s-maxage` + `immutable`, so the CDN caches them after the first request; `index.html` is `no-cache` (410 bytes).

### The API is bundled before Vercel sees it

Verified by running `vercel build` locally (CLI 69.2.0, `@vercel/fastify` builder 36.0.0):

1. **Entry detection trap.** The Fastify builder looks for `app`, `index`, `server`, `src/app`, `src/index`, `src/server` (in that order, `.js/.mjs/.ts/...`) and picks the first file that imports `fastify`. Our `src/app.ts` (which builds but never starts the app) matched before `src/server.ts`.
2. **Different TypeScript settings.** Vercel compiled the TypeScript itself and failed on code that passes our `tsc` (`Property 'headers' does not exist on type 'Response'`).
3. **No bundling.** Vercel's docs say the builder "does not perform application bundling", and the workspace packages are TypeScript source.

So `apps/api/scripts/build.mjs` bundles `src/server.ts` with esbuild into `dist/server.mjs` (workspace packages inlined, npm packages external and traced by Vercel), and `vercel.json` sets `outputDirectory: "dist"`, where the builder then finds `server.mjs`. `--with-space-app` additionally replaces `src/modules/space-app/assets.ts` at bundle time with the built Space App files. CI builds this exact artifact (`Build editorial bundle` step).

A `public/` directory with the Space App was **not** picked up as static files in the local `vercel build` output, which is one more reason to serve it from Fastify.

### Redis over TCP with `node-redis`

- `redis` 6.4 (the official Node client), one `REDIS_URL`, works with Upstash (`rediss://`, TLS cannot be disabled there), Redis Cloud, or a local container. The Vercel Upstash integration also sets a variable named `REDIS_URL`.
- Alternative: `@upstash/redis` over HTTP (no connection to manage, made for serverless). Rejected for now because it ties the code to one vendor and cannot run against a plain Redis in CI. With Fluid compute, instances are reused, so one TCP connection per instance is fine.
- Connection is opened lazily, retried once quickly, then given up; the next request reconnects. While Redis is down, requests get `503 SERVICE_UNAVAILABLE` within about 2 s instead of hanging.

### Deploys from GitHub Actions, Git integration off

`vercel.json` in `apps/web` and `apps/api` sets `git.deploymentEnabled: false`, and `.github/workflows/deploy.yml` deploys only after the CI workflow succeeded on a push to `main`, checking out the exact commit CI tested. Pattern from Vercel's guide ([How can I use GitHub Actions with Vercel?](https://vercel.com/kb/guide/how-can-i-use-github-actions-with-vercel)): `vercel pull` → `vercel build --prod` → `vercel deploy --prebuilt --prod`.

Trade-off: no automatic Vercel preview deployment per pull request. For the editorial project that is intended (OAuth redirect URIs are fixed in the Storyblok plugin settings); for the website it is a candidate for a later preview job.

---

## 3. Environments

| Environment | Where                         | Session store                                         | Storyblok                                                   |
| ----------- | ----------------------------- | ----------------------------------------------------- | ----------------------------------------------------------- |
| local       | `pnpm dev:*`, Vite proxy      | memory (or `REDIS_URL` locally)                       | stand-in OAuth (+ optional PAT), Preview token for web      |
| test / CI   | Vitest, GitHub Actions        | memory; Redis contract tests use the CI Redis service | stand-in, MAPI stub                                         |
| production  | Vercel, `NODE_ENV=production` | Redis, **required**, `rediss://`                      | real OAuth app, Public token (web), Preview token (preview) |

The API refuses to start in production without `REDIS_URL`, with a non-TLS `REDIS_URL`, with plain `http` in `APP_BASE_URL`, or with the local-only aids (`STORYBLOK_PERSONAL_ACCESS_TOKEN`, `STORYBLOK_OAUTH_ORIGIN_OVERRIDE`). Only variable names are printed, never values.

If preview and production ever share one Redis database, give them different `REDIS_KEY_PREFIX` values.

---

## 4. Set up Redis (Upstash)

1. Create a Redis database in [Upstash](https://upstash.com) (or through Vercel → Storage → Marketplace → Upstash, which links it to the project). Pick a region close to the Vercel function region (EU, e.g. Frankfurt, since the Storyblok space is EU).
2. Copy the TCP connection string. It looks like `rediss://default:<password>@<host>:<port>`. It must start with `rediss://`.
3. Put it into the **editorial** project as `REDIS_URL` (Production environment only). Nothing else needs Redis.

Every key starts with `REDIS_KEY_PREFIX` (default `routepilot:`): `session:<sha256>`, `oauth_tx:<sha256>`, `refresh_lock:<sha256>`. Values are AES-256-GCM encrypted except the lock owner token, which is a random value with no meaning outside the lock.

---

## 5. Set up the Vercel projects

For each of the three projects: Vercel → Add New → Project → import `Ramiismaeel/routepilot-content-hub`, then:

- **Root Directory:** `apps/web` (web, web-preview) or `apps/api` (editorial). Framework and build settings come from that directory's `vercel.json`.
- **Node.js Version:** 22.x.
- **Environment variables:** Production environment, from the tables below. Mark secrets as _Sensitive_.

### `routepilot-web`

| Variable                             | Value                                        |
| ------------------------------------ | -------------------------------------------- |
| `NUXT_PUBLIC_STORYBLOK_ACCESS_TOKEN` | Storyblok **Public** token (published only)  |
| `NUXT_PUBLIC_IS_PREVIEW`             | `false`                                      |
| `NUXT_PUBLIC_SITE_URL`               | `https://www.<domain>` (canonical, hreflang) |

### `routepilot-web-preview`

| Variable                             | Value                                |
| ------------------------------------ | ------------------------------------ |
| `NUXT_PUBLIC_STORYBLOK_ACCESS_TOKEN` | Storyblok **Preview** token (drafts) |
| `NUXT_PUBLIC_IS_PREVIEW`             | `true`                               |
| `NUXT_PUBLIC_SITE_URL`               | `https://preview.<domain>`           |

It renders unpublished content: the preview build sends `X-Robots-Tag: noindex, nofollow` on every page (added in M9a). Vercel Deployment Protection would also block the Storyblok Visual Editor, so use it only with a bypass for Storyblok, or rely on the hard-to-guess domain plus `noindex`.

### `routepilot-editorial`

| Variable                  | Value                                                                 |
| ------------------------- | --------------------------------------------------------------------- |
| `NODE_ENV`                | `production`                                                          |
| `APP_BASE_URL`            | `https://editorial.<domain>`                                          |
| `TRUST_PROXY`             | `true` (Vercel sets `X-Forwarded-For`)                                |
| `STORYBLOK_CLIENT_ID`     | from the plugin's OAuth settings                                      |
| `STORYBLOK_CLIENT_SECRET` | from the plugin's OAuth settings (**Sensitive**)                      |
| `SESSION_ENCRYPTION_KEY`  | `openssl rand -base64 32` (**Sensitive**, different per environment)  |
| `REDIS_URL`               | `rediss://...` from Upstash (**Sensitive**)                           |
| `APP_VERSION`             | optional, shown by `/api/health`                                      |
| `NODE_OPTIONS`            | optional: `--enable-source-maps` for TypeScript lines in stack traces |

Never set `STORYBLOK_PERSONAL_ACCESS_TOKEN` or `STORYBLOK_OAUTH_ORIGIN_OVERRIDE` here: the API refuses to start with them in production.

### Domains and HTTPS

Add the domains under each project → Domains. Vercel issues and renews the certificates; plain HTTP is redirected to HTTPS. The API also sends `Strict-Transport-Security` whenever `APP_BASE_URL` is `https`.

---

## 6. Set up GitHub

Repository → Settings:

1. **Environments → New environment `production`.** Optionally add yourself as required reviewer (every deploy then waits for a click).
2. **Environment secrets** (in `production`):
   - `VERCEL_TOKEN`: Vercel → Account Settings → Tokens, scoped to the team.
   - `VERCEL_ORG_ID`: from `.vercel/project.json` after `vercel link`, or Team Settings → General.
   - `VERCEL_PROJECT_ID_WEB`, `VERCEL_PROJECT_ID_WEB_PREVIEW`, `VERCEL_PROJECT_ID_EDITORIAL`: each project → Settings → General.
3. **Variables** (repository or environment):
   - `DEPLOY_ENABLED` = `true`. Until it is set, the deploy workflow skips, so the repository stays green without Vercel credentials.
   - Optional smoke-test URLs: `WEB_URL`, `WEB_PREVIEW_URL`, `EDITORIAL_URL` (production domains, no trailing slash). The editorial smoke test calls `/api/health/ready`, which checks Redis.

---

## 7. Configure Storyblok

| Where in Storyblok                             | Value                                                    |
| ---------------------------------------------- | -------------------------------------------------------- |
| Space → Settings → Visual Editor → Preview URL | `https://preview.<domain>/`                              |
| Plugin (Space App) → URL to your app ("Index") | `https://editorial.<domain>/`                            |
| Plugin → OAuth 2.0 → Redirection endpoint      | `https://editorial.<domain>/api/auth/callback`           |
| Space region                                   | EU; the API derives OAuth and MAPI hosts from `space_id` |

The redirection endpoint must match `OAUTH_REDIRECT_URI` (default `${APP_BASE_URL}/api/auth/callback`) character for character.

---

## 8. Verify a deployment

```bash
# Liveness and readiness (readiness checks Redis)
curl -s https://editorial.<domain>/api/health
curl -s https://editorial.<domain>/api/health/ready     # {"data":{"status":"ready","store":"redis"}}

# Space App document: CSP that only Storyblok may frame, HSTS, no caching
curl -sI https://editorial.<domain>/ | grep -iE 'content-security|strict-transport|cache-control'

# Website: ISR cache header and canonical
curl -sI https://www.<domain>/ | grep -iE 'cache|x-vercel'
```

Then open the space in Storyblok: the Visual Editor should load the preview project, and the plugin should load the dashboard and start the OAuth flow.

## 9. Rollback

Vercel → project → Deployments → a previous deployment → **Instant Rollback**. Because the Space App is inside the editorial deployment, rolling it back also rolls back the matching API, so the two can never disagree. Sessions in Redis survive a rollback (same key format; changing `SESSION_ENCRYPTION_KEY` signs everyone out, which is the way to invalidate all sessions).

## 10. Known limitations (to address in M9b or later)

- **Rate limits are per instance.** `@fastify/rate-limit` keeps counters in memory; with several instances the effective limit is higher. Options: its Redis store (it expects an `ioredis` client) or Vercel Firewall rules. Reviewed in M9b.
- **No on-demand revalidation.** The website refreshes published content through ISR expiry (300 s). A Storyblok publish webhook calling Vercel's revalidation is a later extension.
- **No preview deployments per pull request** (see section 2).
- **Live OAuth inside Storyblok** is still unverified (plan restriction on Space Plugins).
