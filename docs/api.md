# API (apps/api)

Fastify 5 on Node 22. The Space App calls it on its own origin (`/api/*`), so there is no CORS configuration: a browser on any other origin can't read the responses.

## Request lifecycle

```mermaid
sequenceDiagram
  participant C as Client (Space App)
  participant F as Fastify
  participant RL as Rate limit (onRequest)
  participant A as requireAuth (preHandler)
  participant H as Handler
  participant E as Error handler

  C->>F: GET /api/session
  F->>F: new request id (UUID), log line with redacted URL
  F->>RL: count request for this client
  alt over the limit
    RL-->>E: { statusCode: 429 }
  end
  F->>A: request.auth set? (M6 session plugin fills it)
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

| Endpoint                                                                | Auth    | Status                                  |
| ----------------------------------------------------------------------- | ------- | --------------------------------------- |
| `GET /api/health`                                                       | none    | M0. Not rate limited.                   |
| `GET /api/session`                                                      | session | M5. Always 401 until login exists (M6). |
| `GET /api/auth/start`, `/callback`, `POST /api/auth/logout`             | -       | M6                                      |
| `GET /api/stories`, `/api/content-audit`, `/api/content-audit/:storyId` | session | M7                                      |

## Cross-cutting pieces

| Concern          | Where                                 | Notes                                                                                                                           |
| ---------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Configuration    | `src/config/env.ts`                   | Zod-validated at boot; the process stops on invalid config and prints names, not values.                                        |
| Errors           | `src/plugins/error-handler.ts`        | One envelope for every error. Unknown errors become `INTERNAL_ERROR` without internals.                                         |
| Authentication   | `src/plugins/auth.ts`                 | `request.auth` (user + space, never tokens) and the `requireAuth` preHandler.                                                   |
| Rate limiting    | `src/plugins/rate-limit.ts`           | `@fastify/rate-limit`, per IP, in memory. Per session and Redis-backed later.                                                   |
| Security headers | `src/plugins/security-headers.ts`     | `x-request-id`, `nosniff`, `no-store`, `no-referrer`.                                                                           |
| Logging          | `src/app.ts`, `src/lib/redact-url.ts` | Pino. `authorization`, `cookie`, `set-cookie` redacted by path; `code`, `state` and token query parameters redacted in the URL. |

## Environment

| Variable                | Default           | Purpose                                                       |
| ----------------------- | ----------------- | ------------------------------------------------------------- |
| `NODE_ENV`              | `development`     | `development` enables pretty logs                             |
| `PORT`, `HOST`          | `3001`, `0.0.0.0` | Listen address                                                |
| `LOG_LEVEL`             | `info`            | Pino level                                                    |
| `APP_VERSION`           | `0.0.0`           | Returned by health                                            |
| `TRUST_PROXY`           | `false`           | `true` on Vercel so `request.ip` is the client, not the proxy |
| `RATE_LIMIT_PER_MINUTE` | `120`             | Requests per client per minute                                |

## Run it

```
pnpm --filter @routepilot/api dev
curl -i http://localhost:3001/api/health
curl -i http://localhost:3001/api/session     # 401 UNAUTHENTICATED until M6
```
