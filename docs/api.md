# API (apps/api)

Fastify 5 on Node 22. The Space App calls it on its own origin (`/api/*`), so there is no CORS configuration: a browser on any other origin can't read the responses.

## Request lifecycle

```mermaid
sequenceDiagram
  participant C as Client (Space App)
  participant F as Fastify
  participant SE as Session (onRequest)
  participant RL as Rate limit (preValidation)
  participant A as requireAuth (preHandler)
  participant H as Handler
  participant E as Error handler

  C->>F: GET /api/session (cookie rp_sid)
  F->>F: new request id (UUID), log line with redacted URL
  F->>SE: cookie maps to a live session? set request.auth + sessionId
  F->>RL: count request for this session (or IP when anonymous)
  alt over the limit
    RL-->>E: { statusCode: 429 }
  end
  F->>A: request.auth set?
  alt not signed in
    A-->>E: AppError UNAUTHENTICATED
  end
  F->>H: Zod-parse query/params, do the work
  H-->>F: { data, meta? }
  E-->>F: { error: { code, message, requestId, details? } }
  F->>C: response + x-request-id, nosniff, no-store, no-referrer
```

## Response envelope

Defined once in `packages/shared` and used by the API and the Space App:

- Success: `{ "data": ..., "meta": { "page", "perPage", "total" } }`. `meta` is only present on lists.
- Error: `{ "error": { "code", "message", "requestId", "details"? } }`.

| Code                  | HTTP | When                                                              |
| --------------------- | ---- | ----------------------------------------------------------------- |
| `BAD_REQUEST`         | 400  | Malformed request (invalid JSON, ...)                             |
| `VALIDATION_ERROR`    | 400  | Zod rejected query/params/body; `details` = `[{ path, message }]` |
| `UNAUTHENTICATED`     | 401  | No session                                                        |
| `FORBIDDEN`           | 403  | Signed in, but not allowed (e.g. another space)                   |
| `NOT_FOUND`           | 404  | Unknown route or resource                                         |
| `RATE_LIMITED`        | 429  | Too many requests; `retry-after` header says when to retry        |
| `UPSTREAM_ERROR`      | 502  | Storyblok failed                                                  |
| `SERVICE_UNAVAILABLE` | 503  | The session store (Redis) is unreachable (M9a)                    |
| `INTERNAL_ERROR`      | 500  | A bug; details only in the log                                    |

## Endpoints

| Endpoint                            | Auth    | Status                                                                                                                                         |
| ----------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                   | none    | M0. Liveness, touches nothing else. Not rate limited.                                                                                          |
| `GET /api/health/ready`             | none    | M9a. Readiness: pings the session store; `{ status: "ready", store: "redis" \| "memory" }` or 503 `SERVICE_UNAVAILABLE`.                       |
| `GET /`, `/index.html`, `/assets/*` | none    | M9a. The built Space App, embedded in the bundle (only in deployments; Vite serves it in development). See [deployment.md](deployment.md).     |
| `GET /api/session`                  | session | `{ user, space, roles }`, never tokens. 401 starts the login.                                                                                  |
| `GET /api/auth/start`               | none    | M6. Creates state + PKCE, sets `rp_tx`, 302 to Storyblok authorize.                                                                            |
| `GET /api/auth/callback`            | `rp_tx` | M6. Validates, exchanges the code, creates the session, 302 to `/` or `/?auth_error=<reason>`.                                                 |
| `POST /api/auth/logout`             | CSRF    | M6. Deletes the session, clears `rp_sid`, 204. Needs header `x-routepilot-csrf: 1`.                                                            |
| `GET /api/stories`                  | session | M7. One page of stories from the Management API (`page`, `perPage`, `search`).                                                                 |
| `GET /api/content-audit`            | session | M7. Space-wide audit: summary + filtered list (`locale`, `status`, `contentType`, `search`, `page`, `perPage`). Own limit: 20/min per session. |
| `GET /api/content-audit/:storyId`   | session | M7. Full issue list for one story, from fresh content.                                                                                         |

The OAuth flow, cookies and refresh are explained in [oauth-flow.md](oauth-flow.md).

## Cross-cutting pieces

| Concern          | Where                                 | Notes                                                                                                                            |
| ---------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Configuration    | `src/config/env.ts`                   | Zod-validated at boot; the process stops on invalid config and prints names, not values.                                         |
| Errors           | `src/plugins/error-handler.ts`        | One envelope for every error. Unknown errors become `INTERNAL_ERROR` without internals.                                          |
| Authentication   | `src/plugins/auth.ts`                 | `request.auth` (user + space + roles, never tokens) and the `requireAuth` preHandler.                                            |
| Session          | `src/plugins/session.ts`              | Resolves the `rp_sid` cookie to `request.auth` on every request; unknown ids stay anonymous.                                     |
| CSRF             | `src/plugins/csrf.ts`                 | `requireCsrfHeader` preHandler for state-changing routes (the cookie is `SameSite=None`).                                        |
| Rate limiting    | `src/plugins/rate-limit.ts`           | `@fastify/rate-limit`, per verified session or per IP, in memory (per instance on Vercel; reviewed in M9b).                      |
| Session store    | `src/session/`                        | `KeyValueStore`: `RedisStore` (deployments, required in production) or `MemoryStore` (local, tests). One contract test for both. |
| Security headers | `src/plugins/security-headers.ts`     | `x-request-id`, `nosniff`, `no-store`, `no-referrer`; HSTS when `APP_BASE_URL` is https. Space App CSP in `modules/space-app`.   |
| Logging          | `src/app.ts`, `src/lib/redact-url.ts` | Pino. `authorization`, `cookie`, `set-cookie` redacted by path; `code`, `state` and token query parameters redacted in the URL.  |

## Environment

| Variable                          | Default                             | Purpose                                                                                      |
| --------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------- |
| `NODE_ENV`                        | `development`                       | `development` enables pretty logs                                                            |
| `PORT`, `HOST`                    | `3001`, `0.0.0.0`                   | Listen address                                                                               |
| `LOG_LEVEL`                       | `info`                              | Pino level                                                                                   |
| `APP_VERSION`                     | `0.0.0`                             | Returned by health                                                                           |
| `TRUST_PROXY`                     | `false`                             | `true` on Vercel so `request.ip` is the client, not the proxy                                |
| `RATE_LIMIT_PER_MINUTE`           | `120`                               | Requests per client per minute                                                               |
| `STORYBLOK_CLIENT_ID`             | required                            | From the plugin's OAuth settings                                                             |
| `STORYBLOK_CLIENT_SECRET`         | required, **secret**                | Never leaves the server                                                                      |
| `APP_BASE_URL`                    | required                            | Origin of Space App + API. https, except `http://localhost` outside production               |
| `OAUTH_REDIRECT_URI`              | `${APP_BASE_URL}/api/auth/callback` | Must match the plugin settings exactly                                                       |
| `SESSION_ENCRYPTION_KEY`          | required, **secret**                | 32 bytes base64 (`openssl rand -base64 32`), AES-256-GCM for sessions at rest                |
| `SESSION_TTL_SECONDS`             | `28800` (8 h)                       | Absolute session lifetime                                                                    |
| `STORYBLOK_OAUTH_ORIGIN_OVERRIDE` | unset                               | Local stand-in only; refused in production                                                   |
| `MAPI_REQUESTS_PER_SECOND`        | `3`                                 | Management API requests per second per space (3 Starter, 6 paid plans; max 6)                |
| `AUDIT_MAX_STORIES`               | `300`                               | Stories audited per `/api/content-audit` call; above it the result is `truncated`            |
| `AUDIT_RATE_LIMIT_PER_MINUTE`     | `20`                                | Per-session limit for `/api/content-audit`                                                   |
| `STORYBLOK_PERSONAL_ACCESS_TOKEN` | unset, **secret**                   | Local dev only: MAPI calls use this PAT instead of the editor token; refused in production   |
| `REDIS_URL`                       | unset, **secret**                   | `redis://` or `rediss://`. Unset = in-memory store. Required (and `rediss://`) in production |
| `REDIS_KEY_PREFIX`                | `routepilot:`                       | Namespace for all keys; differ per environment if one Redis is shared                        |

## Run it

```
pnpm --filter @routepilot/api dev             # reads apps/api/.env if present
curl -i http://localhost:3001/api/health
curl -i http://localhost:3001/api/session     # 401 UNAUTHENTICATED until you sign in
```

To try the whole login locally against the labelled OAuth stand-in, see [oauth-flow.md, section 9](oauth-flow.md#9-testing-oauth-without-production-secrets).

## Content endpoints (M7)

```mermaid
sequenceDiagram
  autonumber
  participant SPA as Space App
  participant API as apps/api
  participant AS as AuthService
  participant C as Audit cache
  participant M as Management API

  SPA->>API: GET /api/content-audit?locale=de&status=incomplete
  API->>API: requireAuth, Zod-parse query, locale known?
  API->>AS: getAccessContext(sessionId)
  AS-->>API: { accessToken, region, spaceId } (refreshed if < 60 s left)
  API->>M: GET /v1/spaces/{session space}/stories?story_only=true&per_page=100 (Bearer)
  M-->>API: stories WITHOUT content + total header (repeat per page)
  loop each story, 3 requests/s per space
    API->>C: audit for (space, id, updated_at)?
    alt cached
      C-->>API: StoryAudit
    else not cached
      API->>M: GET /v1/spaces/{space}/stories/{id}
      M-->>API: story with content
      API->>API: auditStory() from packages/content-quality, cache it
    end
  end
  API->>API: summary (whole space), filter by locale/status/type/search, paginate
  API-->>SPA: { data: { summary, scope, stories }, meta: { page, perPage, total } }
```

| Piece                  | Where                                       | Notes                                                                                                                                                                                                                      |
| ---------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Management API adapter | `src/adapters/storyblok-mapi/client.ts`     | Wraps the official `@storyblok/management-api-client` (region host, `Bearer` vs raw PAT header, proactive rate limiting, retry on 429). Adds Zod validation of the fields we read and maps every failure to an `AppError`. |
| Credential choice      | `src/modules/auth/management-api-access.ts` | The editor's OAuth token, or the dev-mode PAT. The space always comes from the session.                                                                                                                                    |
| Stories                | `src/modules/stories/stories.routes.ts`     | One MAPI list request per call.                                                                                                                                                                                            |
| Audit                  | `src/modules/content-audit/`                | Service (MAPI to engine), per-version cache, routes.                                                                                                                                                                       |
| Contract               | `packages/shared/src/content.ts`            | Query and response schemas shared with the Space App. The summary has `byRule` (issues) and, since M8, `storiesByRule` (stories with at least one issue of the rule).                                                      |

**Why one request per story:** the Management API's list endpoint returns stories without `content` ([Retrieve Multiple Stories](https://www.storyblok.com/docs/api/management/stories/retrieve-multiple-stories)). The cache key contains `updated_at`, so only stories saved since the last audit are fetched again. A cold audit of 300 stories takes about 100 s at 3 requests/s; that is why `AUDIT_MAX_STORIES` exists and why a background job is the production design (see interview notes).

**Error mapping:** Storyblok 401 to `UNAUTHENTICATED` (the Space App signs in again), 403 to `FORBIDDEN`, 404 to `NOT_FOUND`, 429 after two retries to `RATE_LIMITED`, everything else (5xx, timeouts, malformed 200) to `UPSTREAM_ERROR` 502. Messages are our own; Storyblok's response body is never echoed.

### Real data locally (dev mode with a Personal Access Token)

A free Storyblok plan cannot register an OAuth app, so locally the login goes through the stand-in and the data comes from your real space through a Personal Access Token that only the API holds.

1. In Storyblok: My account, Personal access tokens, create one with read access to your space only. Treat it like a password.
2. `apps/api/.env`: the stand-in variables from [oauth-flow.md, section 9](oauth-flow.md#9-testing-oauth-without-production-secrets) plus

   ```
   STORYBLOK_OAUTH_ORIGIN_OVERRIDE=http://127.0.0.1:4010
   STORYBLOK_PERSONAL_ACCESS_TOKEN=<your PAT>
   STAND_IN_SPACE_ID=<your space id>
   ```

   `STAND_IN_SPACE_ID` makes the stand-in sign you in "to" your real space, so the API asks Storyblok for that space's stories.

3. `pnpm --filter @routepilot/api oauth:stand-in` and `pnpm dev:api` in two terminals, then `pnpm dev:space-app`, open http://localhost:5173 and sign in.
4. In the browser console of that page: `await (await fetch('/api/content-audit')).json()`.

The API logs a `DEV MODE` warning at start. `NODE_ENV=production` refuses to boot with a PAT set.
