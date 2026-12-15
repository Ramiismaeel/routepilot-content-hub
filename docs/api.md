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

| Code               | HTTP | When                                                              |
| ------------------ | ---- | ----------------------------------------------------------------- |
| `BAD_REQUEST`      | 400  | Malformed request (invalid JSON, ...)                             |
| `VALIDATION_ERROR` | 400  | Zod rejected query/params/body; `details` = `[{ path, message }]` |
| `UNAUTHENTICATED`  | 401  | No session                                                        |
| `FORBIDDEN`        | 403  | Signed in, but not allowed (e.g. another space)                   |
| `NOT_FOUND`        | 404  | Unknown route or resource                                         |
| `RATE_LIMITED`     | 429  | Too many requests; `retry-after` header says when to retry        |
| `UPSTREAM_ERROR`   | 502  | Storyblok failed                                                  |
| `INTERNAL_ERROR`   | 500  | A bug; details only in the log                                    |

## Endpoints

| Endpoint                                                                | Auth    | Status                                                                                         |
| ----------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------- |
| `GET /api/health`                                                       | none    | M0. Not rate limited.                                                                          |
| `GET /api/session`                                                      | session | `{ user, space, roles }`, never tokens. 401 starts the login.                                  |
| `GET /api/auth/start`                                                   | none    | M6. Creates state + PKCE, sets `rp_tx`, 302 to Storyblok authorize.                            |
| `GET /api/auth/callback`                                                | `rp_tx` | M6. Validates, exchanges the code, creates the session, 302 to `/` or `/?auth_error=<reason>`. |
| `POST /api/auth/logout`                                                 | CSRF    | M6. Deletes the session, clears `rp_sid`, 204. Needs header `x-routepilot-csrf: 1`.            |
| `GET /api/stories`, `/api/content-audit`, `/api/content-audit/:storyId` | session | M7                                                                                             |

The OAuth flow, cookies and refresh are explained in [oauth-flow.md](oauth-flow.md).

## Cross-cutting pieces

| Concern          | Where                                 | Notes                                                                                                                           |
| ---------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Configuration    | `src/config/env.ts`                   | Zod-validated at boot; the process stops on invalid config and prints names, not values.                                        |
| Errors           | `src/plugins/error-handler.ts`        | One envelope for every error. Unknown errors become `INTERNAL_ERROR` without internals.                                         |
| Authentication   | `src/plugins/auth.ts`                 | `request.auth` (user + space + roles, never tokens) and the `requireAuth` preHandler.                                           |
| Session          | `src/plugins/session.ts`              | Resolves the `rp_sid` cookie to `request.auth` on every request; unknown ids stay anonymous.                                    |
| CSRF             | `src/plugins/csrf.ts`                 | `requireCsrfHeader` preHandler for state-changing routes (the cookie is `SameSite=None`).                                       |
| Rate limiting    | `src/plugins/rate-limit.ts`           | `@fastify/rate-limit`, per verified session or per IP, in memory. Redis-backed in M9.                                           |
| Security headers | `src/plugins/security-headers.ts`     | `x-request-id`, `nosniff`, `no-store`, `no-referrer`.                                                                           |
| Logging          | `src/app.ts`, `src/lib/redact-url.ts` | Pino. `authorization`, `cookie`, `set-cookie` redacted by path; `code`, `state` and token query parameters redacted in the URL. |

## Environment

| Variable                          | Default                             | Purpose                                                                        |
| --------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------ |
| `NODE_ENV`                        | `development`                       | `development` enables pretty logs                                              |
| `PORT`, `HOST`                    | `3001`, `0.0.0.0`                   | Listen address                                                                 |
| `LOG_LEVEL`                       | `info`                              | Pino level                                                                     |
| `APP_VERSION`                     | `0.0.0`                             | Returned by health                                                             |
| `TRUST_PROXY`                     | `false`                             | `true` on Vercel so `request.ip` is the client, not the proxy                  |
| `RATE_LIMIT_PER_MINUTE`           | `120`                               | Requests per client per minute                                                 |
| `STORYBLOK_CLIENT_ID`             | required                            | From the plugin's OAuth settings                                               |
| `STORYBLOK_CLIENT_SECRET`         | required, **secret**                | Never leaves the server                                                        |
| `APP_BASE_URL`                    | required                            | Origin of Space App + API. https, except `http://localhost` outside production |
| `OAUTH_REDIRECT_URI`              | `${APP_BASE_URL}/api/auth/callback` | Must match the plugin settings exactly                                         |
| `SESSION_ENCRYPTION_KEY`          | required, **secret**                | 32 bytes base64 (`openssl rand -base64 32`), AES-256-GCM for sessions at rest  |
| `SESSION_TTL_SECONDS`             | `28800` (8 h)                       | Absolute session lifetime                                                      |
| `STORYBLOK_OAUTH_ORIGIN_OVERRIDE` | unset                               | Local stand-in only; refused in production                                     |

## Run it

```
pnpm --filter @routepilot/api dev             # reads apps/api/.env if present
curl -i http://localhost:3001/api/health
curl -i http://localhost:3001/api/session     # 401 UNAUTHENTICATED until you sign in
```

To try the whole login locally against the labelled OAuth stand-in, see [oauth-flow.md, section 9](oauth-flow.md#9-testing-oauth-without-production-secrets).
