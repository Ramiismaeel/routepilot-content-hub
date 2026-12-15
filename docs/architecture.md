# RoutePilot Content Hub: Architecture (Part 1)

> Status: design only, no application code yet.
> Last verified against official docs: 2026-12-12. Every "Verified" note below points to the source that was checked. Anything marked **To verify** is a known unknown that a later milestone must confirm before code depends on it.

---

## 1. What we are building

RoutePilot Content Hub is three deployable applications and three shared packages in one pnpm monorepo:

| Unit                       | Kind                                                       | Audience                                      | Talks to                                                             |
| -------------------------- | ---------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------- |
| `apps/web`                 | Nuxt 4 website (SSR + ISR)                                 | Public visitors, editors in the Visual Editor | Storyblok **Content Delivery API** (read-only, public/preview token) |
| `apps/space-app`           | Vue 3 + Vite SPA, embedded as a Storyblok **Space Plugin** | Editors inside Storyblok                      | Only our own `apps/api`                                              |
| `apps/api`                 | Fastify + TypeScript backend                               | The Space App                                 | Storyblok **OAuth** endpoints, Storyblok **Management API**, Redis   |
| `packages/content-quality` | Pure TypeScript analysis engine                            | Used by `apps/api`                            | Nothing (no I/O)                                                     |
| `packages/shared`          | Zod schemas + inferred types for the API contract          | `apps/api`, `apps/space-app`                  | Nothing                                                              |
| `packages/content-model`   | TypeScript types for Storyblok blocks and content types    | `apps/web`, `packages/content-quality`        | Nothing                                                              |

The public website and the editorial tooling share **no runtime code paths**. They only share type definitions of the content model. If the API is down, the website still works, and vice versa.

---

## 2. Architecture diagram

```mermaid
flowchart LR
  subgraph Visitors
    V[Browser: public visitor]
  end

  subgraph Storyblok["Storyblok (app.storyblok.com)"]
    VE[Visual Editor iframe host]
    SP[Space Plugin iframe host]
    CDA[(Content Delivery API<br/>api.storyblok.com)]
    OAUTH[OAuth endpoints<br/>/oauth/authorize, /oauth/token, /oauth/user_info]
    MAPI[(Management API<br/>mapi.storyblok.com/v1)]
    WH[Webhooks]
  end

  subgraph WebProject["Vercel project: web (routepilot-web)"]
    WEB[apps/web<br/>Nuxt 4 SSR/ISR]
  end

  subgraph EditorialProject["Editorial origin (one domain)"]
    SPA[apps/space-app<br/>Vue 3 static SPA]
    API[apps/api<br/>Fastify function]
    QE[[packages/content-quality]]
    REDIS[(Redis<br/>sessions + OAuth tx)]
  end

  V -->|HTTPS| WEB
  WEB -->|published, public token| CDA
  VE -->|iframe + Bridge| WEB
  WEB -.->|draft, preview token<br/>preview env only| CDA
  WH -.->|optional: revalidate| WEB

  SP -->|iframe| SPA
  SPA -->|same-origin /api/*| API
  API -->|code + PKCE verifier + secret| OAUTH
  API -->|Bearer access token| MAPI
  API --> QE
  API <--> REDIS
```

Three trust zones are visible in the diagram:

1. **Public zone** (`apps/web`): only ever holds a read-only Content Delivery token. Nothing secret.
2. **Browser editorial zone** (`apps/space-app`): runs inside Storyblok's iframe, holds **no tokens at all**, only an opaque, HttpOnly session cookie it cannot read.
3. **Server zone** (`apps/api` + Redis): the only place that ever sees the OAuth Client Secret, authorization codes, access tokens and refresh tokens.

---

## 3. Repository structure

```
routepilot-content-hub/
├─ apps/
│  ├─ web/                     # Nuxt 4 public website
│  │  ├─ app/                  # Nuxt 4 app dir (pages, layouts, components, composables)
│  │  │  ├─ storyblok/         # Block components auto-registered by @storyblok/nuxt
│  │  │  └─ components/        # Presentational UI (no Storyblok knowledge)
│  │  ├─ i18n/locales/         # UI string translations (de.json, en.json)
│  │  ├─ server/               # Nitro routes (e.g. revalidate webhook, later)
│  │  └─ tests/e2e/            # Playwright
│  ├─ space-app/               # Vue 3 + Vite SPA for the Space Plugin
│  │  ├─ src/
│  │  │  ├─ features/          # dashboard, story-list, story-detail
│  │  │  ├─ api/               # typed fetch client using packages/shared schemas
│  │  │  └─ composables/
│  │  └─ tests/
│  └─ api/                     # Fastify backend
│     ├─ src/
│     │  ├─ server.ts          # entrypoint (Vercel detects src/server.ts)
│     │  ├─ app.ts             # buildApp(): registers plugins, routes; used by tests
│     │  ├─ config/            # env parsing with Zod (fail fast on boot)
│     │  ├─ plugins/           # error-handler, auth guard, rate-limit, logging redaction
│     │  ├─ modules/
│     │  │  ├─ auth/           # routes, oauth service, pkce/state utils
│     │  │  ├─ stories/        # routes + service
│     │  │  └─ audit/          # routes + service (calls content-quality)
│     │  ├─ adapters/
│     │  │  ├─ storyblok-oauth/   # token + user_info HTTP calls
│     │  │  └─ storyblok-mapi/    # Management API client (paging, 429 backoff)
│     │  └─ session/           # SessionStore interface, Redis + in-memory impls, crypto
│     └─ tests/                # Vitest integration tests (fastify.inject)
├─ packages/
│  ├─ content-model/           # Block/content-type TS types (source of truth for Part 2)
│  ├─ content-quality/         # Rules engine + unit tests, zero I/O
│  └─ shared/                  # Zod schemas: API envelope, DTOs, query params
├─ tooling/
│  └─ tsconfig/                # tsconfig.base.json (strict), shared ESLint config
├─ docs/
│  ├─ architecture.md          # this file
│  ├─ storyblok-setup.md       # Part 2 + Space Plugin registration steps
│  ├─ oauth-flow.md            # Part 6 deep dive
│  └─ interview-notes.md       # Part 12
├─ .github/workflows/ci.yml
├─ .env.example                # per-app sections, names only
├─ pnpm-workspace.yaml
└─ package.json
```

### Deviations from the suggested structure, and why

| Change                                         | Reason                                                                                                                                                                                                                            |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/types` folded into `packages/shared` | The API contract is defined once as Zod schemas, and the types are inferred with `z.infer`. A separate types package would create two sources of truth that can drift.                                                            |
| New `packages/content-quality`                 | Part 8 asks for an analysis engine that is independent of the dashboard. A package with zero I/O is the cleanest way to prove that: it can be unit-tested with JSON fixtures and could later run in a CLI, a webhook or a CI job. |
| New `packages/content-model`                   | The block types are needed by both the website (rendering) and the quality engine (rules). They are not part of the HTTP contract, so they do not belong in `shared`.                                                             |
| `tooling/` instead of a config package         | Keeps the base tsconfig and lint config out of the runtime package graph.                                                                                                                                                         |
| **No Turborepo/Nx at the start**               | pnpm workspaces with `pnpm -r --filter` is enough for 3 apps. Adding Turborepo later is a 10-minute change if CI gets slow. Avoids overengineering (rule 10).                                                                     |

---

## 4. Application responsibilities

### 4.1 `apps/web` (public website)

- Renders Storyblok stories by slug with `@storyblok/nuxt` (v11.x docs; requires Nuxt ≥ 3.15, Node 22 recommended). **Verified:** [Nuxt SDK docs](https://www.storyblok.com/docs/libraries/js/nuxt-sdk).
- Uses `useAsyncStoryblok` for SSR-friendly fetching, `<StoryblokComponent :blok>` for dynamic block rendering, `v-editable` on block roots, and the Storyblok Bridge for live preview.
- Locale routing with `@nuxtjs/i18n` v10 (`de`, `en`; architecture ready for `fr`), hreflang + canonical via the module's SEO helpers.
- Separates presentation (`app/components`, no Storyblok types) from Storyblok adapters (`app/storyblok/*`, which map block fields to component props).
- Never calls the Management API. Never sees an OAuth token.

### 4.2 `apps/space-app` (RoutePilot Editorial Health)

- A static Vue 3 SPA loaded by Storyblok inside an iframe. Storyblok appends `space_id` and `user_id` query params to the plugin URL. **Verified:** [Space Plugins docs](https://www.storyblok.com/docs/plugins/space-plugins).
- On mount: if it is running as a top-level window (`window.top === window.self`), it redirects to `https://app.storyblok.com/oauth/app_redirect` so Storyblok re-opens it inside the iframe. **Verified:** [OAuth flow docs](https://www.storyblok.com/docs/plugins/oauth-authorization-flow).
- Calls `GET /api/session` to find out whether it is authenticated; if not, navigates to `/api/auth/start`.
- Renders the dashboard, search, filters and story detail views from API responses only. No business logic: it never decides whether a story is "incomplete"; the API tells it.
- UI kit: Tailwind 4, same tokens as `apps/web` (decided in M8: the design system's `latest` npm tag is a 4.0 beta). Details in [space-app.md](space-app.md).

### 4.3 `apps/api` (Fastify backend)

- **Auth module:** OAuth 2.0 Authorization Code + PKCE + state, token exchange, refresh, logout, session lookup.
- **Stories module:** paginated, filtered story listing proxied from the Management API.
- **Audit module:** fetches stories, runs `content-quality`, returns summary + per-story results.
- **Cross-cutting plugins:** Zod-validated env config, central error handler mapping errors to a consistent envelope, auth guard (`preHandler`), per-session rate limiting, Pino logging with redaction of `authorization`, `cookie`, `code`, `refresh_token`, `access_token`.

### 4.4 `packages/content-quality`

- Input: a normalised story (`{ id, slug, fullSlug, contentType, content, translatedSlugs, ... }`) plus a configuration (`locales`, required fields per content type).
- Output: `AuditResult { storyId, score, issues: Issue[] }` where `Issue = { ruleId, severity, locale?, path, message }`.
- Rules are small pure functions (`missingSeoTitle`, `missingMetaDescription`, `missingTranslation`, `emptyHeading`, `missingAltText`, `missingRequiredField`). Adding a rule never touches the API or UI.

### 4.5 `packages/shared`

- `ApiSuccess<T> = { data: T; meta?: { page, perPage, total } }`
- `ApiError = { error: { code: string; message: string; requestId: string; details?: unknown } }`
- Query schemas (`StoriesQuery`, `AuditQuery`) used by Fastify for validation and by the SPA for building URLs. One schema, two consumers.

---

## 5. API communication flow

All Space App traffic goes to the **same origin** that serves the SPA (`https://editorial.<domain>/api/*`). That decision removes CORS from the design entirely and keeps the session cookie first-party relative to the app's own domain.

```mermaid
sequenceDiagram
  autonumber
  participant SB as Storyblok UI (top frame)
  participant SPA as Space App (iframe)
  participant API as apps/api
  participant R as Redis
  participant M as Management API

  SB->>SPA: load https://editorial.../?space_id=123&user_id=456
  SPA->>API: GET /api/session (cookie: __Host-rp_sid)
  API->>R: load session by sid
  alt no valid session
    API-->>SPA: 401 error.code UNAUTHENTICATED
    SPA->>API: navigate to /api/auth/start?space_id=123
    Note over SPA,API: OAuth flow, see section 6
  else session valid
    API-->>SPA: 200 { data: { user, space } }
  end
  SPA->>API: GET /api/content-audit?locale=de&status=incomplete&page=1
  API->>API: auth guard: session.spaceId === query space?
  API->>R: get tokens (refresh if expiring in < 60s)
  API->>M: GET /v1/spaces/123/stories?page=1&per_page=... (Bearer)
  M-->>API: stories + `total` header
  API->>API: content-quality.analyse(stories)
  API-->>SPA: 200 { data: AuditSummary, meta: { page, total } }
```

### Endpoint responsibilities

| Endpoint                          | Auth      | Responsibility                                                                                                                                                                                       |
| --------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                 | none      | Liveness. Returns `{ status: "ok", version }`. Does not touch Storyblok or Redis (a separate `/api/health/ready` can).                                                                               |
| `GET /api/auth/start`             | none      | Validate `space_id` query (Zod), create state + PKCE pair, store them server-side, set short-lived tx cookie, 302 to Storyblok authorize URL.                                                        |
| `GET /api/auth/callback`          | tx cookie | Validate state, exchange code, call `user_info`, verify space, create session, 302 back to the SPA.                                                                                                  |
| `POST /api/auth/logout`           | session   | Delete session in Redis, expire cookie. (Storyblok token revocation: **To verify** whether an endpoint exists; do not invent one.)                                                                   |
| `GET /api/session`                | session   | Who am I: `{ user: { id, name }, space: { id, name }, roles }`. Never returns tokens.                                                                                                                |
| `GET /api/stories`                | session   | Paginated, searchable story list (`page`, `perPage`, `search`). Built in M7 without `locale`/`contentType`: the MAPI list has no content-type filter, and locale applies to the audit, not the list. |
| `GET /api/content-audit`          | session   | Space-wide summary: totals, counts per rule, filtered list of stories with issues.                                                                                                                   |
| `GET /api/content-audit/:storyId` | session   | Full validation result for one story. `storyId` validated as a positive integer.                                                                                                                     |

---

## 6. Authentication flow (OAuth 2.0 Authorization Code + PKCE)

### 6.1 Facts verified in the official docs

| Item                     | Value                                                                                                                                                  | Source                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Authorize URL            | `https://app.storyblok.com/oauth/authorize`                                                                                                            | [OAuth flow](https://www.storyblok.com/docs/plugins/oauth-authorization-flow) |
| Authorize params         | `client_id`, `response_type=code`, `redirect_uri`, `scope` (`read_content` / `write_content`), `state`, `code_challenge`, `code_challenge_method=S256` | same                                                                          |
| Callback                 | `{redirect_uri}?code=…&state=…&space_id=…` (space id arrives here, not in the token response)                                                          | same                                                                          |
| Token endpoint (EU)      | `https://api.storyblok.com/oauth/token` (US `api-us`, CA `api-ca`, AP `api-ap`, CN `app.storyblokchina.cn`)                                            | same                                                                          |
| Token request            | `grant_type=authorization_code`, `code`, `code_verifier`, `client_id`, `client_secret`, `redirect_uri`                                                 | same                                                                          |
| Token response           | `access_token`, `refresh_token`, `token_type=bearer`, `expires_in` (example: 899 s, so ~15 min)                                                        | same                                                                          |
| Refresh                  | same endpoint, `grant_type=refresh_token`, `refresh_token`, `client_id`, `client_secret`                                                               | same                                                                          |
| User info                | `GET https://api.storyblok.com/oauth/user_info` (regional), returns `user`, `space`, `roles`                                                           | same                                                                          |
| Region lookup            | `getRegion(spaceId)` from `@storyblok/region-helper`                                                                                                   | same                                                                          |
| Management API base (EU) | `https://mapi.storyblok.com/v1` (US/CA/AP/CN differ)                                                                                                   | [MAPI intro](https://www.storyblok.com/docs/api/management)                   |
| MAPI rate limit          | 3 req/s on Starter, 6 req/s on paid plans; back off on `429`                                                                                           | same                                                                          |
| Iframe return            | top-level window → `https://app.storyblok.com/oauth/app_redirect`                                                                                      | [OAuth flow](https://www.storyblok.com/docs/plugins/oauth-authorization-flow) |

Note the asymmetry: in the EU the **token** host is `api.storyblok.com` but the **Management API** host is `mapi.storyblok.com`. The region map lives in one place (`adapters/storyblok-oauth/regions.ts`) and is unit-tested.

### 6.2 Sequence

```mermaid
sequenceDiagram
  autonumber
  participant U as Editor (browser)
  participant SPA as Space App
  participant API as apps/api
  participant R as Redis
  participant AS as Storyblok OAuth
  participant UI as Storyblok user_info

  SPA->>API: GET /api/auth/start?space_id=123
  API->>API: state = base64url(32 random bytes)<br/>verifier = base64url(32 random bytes)<br/>challenge = base64url(SHA-256(verifier))
  API->>R: SET oauth_tx:{txId} = {state, verifier, spaceId, createdAt} EX 600
  API-->>U: 302 to /oauth/authorize?...&scope=read_content&state&code_challenge&S256<br/>Set-Cookie: __Host-rp_tx=txId (HttpOnly, Secure, SameSite=None, Partitioned, 10 min)
  U->>AS: consent screen (top-level window)
  AS-->>U: 302 to /api/auth/callback?code&state&space_id
  U->>API: GET /api/auth/callback (cookie __Host-rp_tx)
  API->>R: GETDEL oauth_tx:{txId} (single use)
  API->>API: timingSafeEqual(state, stored.state)<br/>space_id === stored.spaceId
  API->>AS: POST {region}/oauth/token (code, code_verifier, client_id, client_secret, redirect_uri)
  AS-->>API: access_token, refresh_token, expires_in
  API->>API: Zod-validate token response
  API->>UI: GET {region}/oauth/user_info (Bearer)
  UI-->>API: user, space, roles
  API->>API: assert user_info.space.id === space_id
  API->>R: SET session:{sid} = encrypt({tokens, expiresAt, userId, spaceId, region, roles}) EX 7d
  API-->>U: 302 to /?space_id&user_id<br/>Set-Cookie: __Host-rp_sid=sid, and expire __Host-rp_tx
  U->>SPA: SPA loads top-level
  SPA->>U: window.top === window.self, so go to app.storyblok.com/oauth/app_redirect
  U->>SPA: Storyblok re-opens SPA inside the iframe, session cookie now present
```

### 6.3 Why each check exists (short version; full detail goes to `oauth-flow.md`)

- **state**: binds the callback to the browser that started the flow. Without it, an attacker can feed their own authorization code into the victim's callback (login CSRF), and the victim would act on the attacker's space.
- **PKCE**: even if an authorization code leaks (logs, referrer, browser history), it is useless without the verifier, which never leaves the server.
- **Single-use tx (GETDEL)**: prevents replaying a callback URL.
- **Space check**: the code was requested for space 123; we confirm the token really belongs to space 123 before storing it under that key. Prevents a session for space A being used against space B's data.
- **Server-side token storage**: the browser only holds a random session id. XSS in the SPA cannot exfiltrate a Storyblok token.
- **Refresh**: access tokens live ~15 minutes. The API refreshes when fewer than 60 s remain, under a per-session lock so two parallel requests do not both spend the refresh token.

### 6.4 Official auth package: use it or not?

The project rules say to prefer `@storyblok/app-extension-auth` if compatible. I inspected the published source of **v2.2.4** (latest, Nov 2026). Findings:

| Aspect            | `@storyblok/app-extension-auth` 2.2.4                                                                                                                                                                                                             | Project requirement                                                |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| PKCE S256 + state | Yes (via `openid-client` v5)                                                                                                                                                                                                                      | ✅                                                                 |
| Scope             | **Hard-coded `read_content write_content`**, with a source comment saying Storyblok currently ignores the scope                                                                                                                                   | ❌ Requirement: `read_content` only                                |
| Token storage     | `authHandler` always uses the cookie adapter: the whole session, **including access and refresh tokens**, is a JWT **signed (not encrypted)** with the client secret, stored in a cookie (`SameSite=None; Secure; HttpOnly; Partitioned`, 7 days) | ⚠️ Not server-side; tokens travel to the browser on every response |
| Pluggable storage | Adapter types exist in the package, but `authHandler` does not accept one yet                                                                                                                                                                     | ❌                                                                 |
| Refresh           | Automatic, 60 s margin                                                                                                                                                                                                                            | ✅                                                                 |
| Framework         | Raw Node `http.RequestListener` (Express/Next examples)                                                                                                                                                                                           | Works in Fastify via `reply.hijack()`                              |

**Decision:** implement the flow ourselves in Fastify, using `node:crypto` for state/PKCE, `fetch` for token calls, and the official `@storyblok/region-helper` for regions. Mirror the official package's behaviour (endpoints, refresh margin, Partitioned cookies) and cite it as the reference implementation. This satisfies "read_content only" and "secure server-side token handling", and it is the version you can explain line by line in an interview. The trade-off (more code to own and test) is acceptable for a project whose purpose is demonstrating OAuth understanding.

**Alternatives to mention in interviews:**

- The official package (fastest, maintained, but cookie-held tokens and fixed scopes).
- **App Bridge** (experimental): Storyblok posts a signed JWT to the iframe via `postMessage` (origin must be `https://app.storyblok.com`), which proves the plugin runs inside a Storyblok space. It complements OAuth but does not replace it for Management API access. Good hardening step after MVP. [Docs](https://www.storyblok.com/docs/plugins/app-bridge)
- **OAuth Scoped Grants**: a newer flow for custom integrations with fine-grained `resource:action` scopes (e.g. `stories:read`) and an `offline_access` scope. Not the Space Plugin mechanism, but worth knowing. [Docs](https://www.storyblok.com/docs/plugins/oauth-scoped-grants)

---

## 7. Storyblok integration strategy

| Concern                         | Strategy                                                                                                                                                                                                                                                                      |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content delivery                | Content Delivery API via `@storyblok/nuxt`. **Public** token in production, **Preview** token only in the preview environment.                                                                                                                                                |
| Draft vs published              | `version: 'draft'` only when the runtime flag `isPreview` is true (preview deployment). Production always requests `published`.                                                                                                                                               |
| Visual Editor                   | Preview URL points to the preview deployment (e.g. `https://preview.<domain>/`). Bridge is enabled only in preview. Blocks use `v-editable`.                                                                                                                                  |
| Iframe embedding of the website | Preview env sends `Content-Security-Policy: frame-ancestors https://app.storyblok.com`. Production can send `frame-ancestors 'none'`.                                                                                                                                         |
| Cache invalidation              | MVP: ISR with a time window. Stretch: Storyblok publish webhook → Nitro route that verifies the webhook signature and triggers revalidation.                                                                                                                                  |
| Management API                  | Only from `apps/api`, only with the editor's OAuth token (acts with the editor's permissions; no shared personal token).                                                                                                                                                      |
| Translations (Part 4)           | Default plan: field-level translation for marketing pages (one story, translatable fields), with translated slugs where useful. **To verify in Part 2/8:** exact shape of translated fields in Management API story JSON, because the missing-translation rule depends on it. |
| Content types                   | Defined manually in the Storyblok UI (Part 2), mirrored in `packages/content-model`. Possible later step: generate types with the Storyblok CLI (**to verify** current command).                                                                                              |

### Rendering strategy (summary; full justification in Part 3)

| Route                      | Strategy                                  | Why                                                                              |
| -------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------- |
| Production marketing pages | ISR / SWR via Nuxt `routeRules` on Vercel | Content changes a few times a day; cached HTML at the edge, fresh enough, cheap. |
| Preview deployment         | SSR, no cache                             | Editors must see drafts immediately.                                             |
| Space App                  | Static SPA                                | Lives behind a login inside an iframe; SEO and SSR bring nothing.                |

---

## 8. Environment configuration

Each app parses its own env with Zod at boot and refuses to start if anything is missing. Names below go into `.env.example` (Part 11). No values are ever committed.

### `apps/web`

| Variable                             | Secret?                | Notes                                                                          |
| ------------------------------------ | ---------------------- | ------------------------------------------------------------------------------ |
| `NUXT_PUBLIC_STORYBLOK_ACCESS_TOKEN` | Low (public by design) | Public token in production, Preview token in preview env. Reaches the browser. |
| `NUXT_PUBLIC_STORYBLOK_REGION`       | No                     | `eu`                                                                           |
| `NUXT_PUBLIC_SITE_URL`               | No                     | For canonical + hreflang                                                       |
| `NUXT_PUBLIC_IS_PREVIEW`             | No                     | Enables draft + Bridge                                                         |
| `NUXT_STORYBLOK_WEBHOOK_SECRET`      | **Yes**                | Server-only, for the optional revalidation webhook                             |

### `apps/api`

| Variable                    | Secret? | Notes                                                                    |
| --------------------------- | ------- | ------------------------------------------------------------------------ |
| `STORYBLOK_CLIENT_ID`       | No      | From the plugin's OAuth settings                                         |
| `STORYBLOK_CLIENT_SECRET`   | **Yes** | Never leaves the server                                                  |
| `APP_BASE_URL`              | No      | `https://editorial.<domain>`; must be absolute + HTTPS                   |
| `OAUTH_REDIRECT_URI`        | No      | `${APP_BASE_URL}/api/auth/callback`; must match Storyblok config exactly |
| `OAUTH_SCOPE`               | No      | `read_content`                                                           |
| `SESSION_ENCRYPTION_KEY`    | **Yes** | 32 bytes, base64; AES-256-GCM for tokens at rest                         |
| `REDIS_URL` / `REDIS_TOKEN` | **Yes** | Upstash or other Redis; in-memory store when `NODE_ENV=test`             |
| `LOG_LEVEL`                 | No      |                                                                          |

### `apps/space-app`

| Variable        | Secret? | Notes                                           |
| --------------- | ------- | ----------------------------------------------- |
| `VITE_API_BASE` | No      | Normally `/api` (same origin), so usually unset |

The Space App deliberately has no Storyblok variables at all.

---

## 9. Deployment strategy

```mermaid
flowchart TB
  GH[GitHub repo] -->|push / PR| CI[GitHub Actions:<br/>install → lint → typecheck → unit/integration → build → e2e]
  CI -->|main| VWEB[Vercel project: web<br/>www.domain]
  CI -->|main| VPREV[Vercel project: web, preview env<br/>preview.domain, draft mode]
  CI -->|main| VED[Vercel project: editorial<br/>editorial.domain<br/>space-app static + /api rewrite]
  CI -->|main| VAPI[Vercel project: api<br/>Fastify function]
  VED -->|rewrite /api/*| VAPI
  VAPI --> UPS[(Upstash Redis)]
```

- **Vercel for everything.** Nuxt is first-class on Vercel (ISR via `routeRules`). Fastify has zero-config support on Vercel: the app becomes a single Vercel Function with Fluid compute, and the entrypoint must be one of a few names such as `src/server.ts` (our choice) or `src/index.ts`. **Verified:** [Vercel Fastify docs](https://vercel.com/docs/frameworks/backend/fastify).
- **Same origin for Space App + API** via a rewrite on the editorial project (`/api/:path*` → API deployment). **To verify in the deployment milestone:** cookie and redirect behaviour through the rewrite. Fallback: serve the SPA from Fastify with `@fastify/static` on one deployment, or host the API on Render/Fly.
- **Update (M9a, 2026-12-15):** implemented the fallback instead of the rewrite: one `editorial` project (root `apps/api`) whose Fastify function serves `/api/*` and the built Space App, bundled with esbuild beforehand. Reasons and what was verified with `vercel build`: [deployment.md](deployment.md), section 2.
- **Serverless consequence:** instances are not sticky, so sessions and OAuth transactions **must** live in Redis, not memory. The `SessionStore` interface has an in-memory implementation for tests and local dev only.
- **Environments:** `local` (HTTPS via mkcert or a tunnel, Storyblok plugin "Preview" OAuth section points here), `preview` (Vercel preview deployments, separate Storyblok plugin URLs), `production`.
- **Storyblok config points:**
  - Visual Editor preview URL → `https://preview.<domain>/`
  - Plugin "Index to your page" → `https://editorial.<domain>/`
  - Plugin "Redirection endpoint" → `https://editorial.<domain>/api/auth/callback`
  - Space region → EU (drives token + MAPI hosts)

---

## 10. Implementation sequence

Each milestone ends with typecheck + tests green before moving on.

| #   | Milestone                                                                                                                                                                                    | Maps to    | Output                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------ |
| M0  | **Bootstrap + account check**: create GitHub repo, pnpm workspace, strict tsconfig, ESLint, Vitest, CI skeleton. Confirm you can create a Space Plugin (Partner Portal or org) on your plan. | Part 1, 11 | Empty apps that build; CI green      |
| M1  | Content model in Storyblok + `packages/content-model` + seed content (de/en)                                                                                                                 | Part 2     | Modelled space, `storyblok-setup.md` |
| M2  | Nuxt website core: dynamic rendering, Visual Editor, Bridge, preview vs prod                                                                                                                 | Part 3     | Working site with live preview       |
| M3  | i18n: routing, fallbacks, hreflang, canonical, translated slugs                                                                                                                              | Part 4     | de/en site                           |
| M4  | `packages/content-quality` with fixture-based unit tests                                                                                                                                     | Part 8     | Engine, no I/O                       |
| M5  | API skeleton: config, health, error handler, envelope, logging redaction, `fastify.inject` tests                                                                                             | Part 7     | Deployable API                       |
| M6  | OAuth + Redis sessions + refresh + space verification                                                                                                                                        | Part 6     | Real login from inside Storyblok     |
| M7  | Management API adapter (pagination, 429 backoff) + stories + audit endpoints                                                                                                                 | Part 7     | Real data                            |
| M8  | Space App UI: dashboard, search, filters, detail                                                                                                                                             | Part 5     | RoutePilot Editorial Health          |
| M9  | Security review, E2E suite, production deploy, README + interview notes                                                                                                                      | Parts 9–12 | Portfolio-ready                      |

M4 deliberately comes before OAuth: it is pure logic, quick to test, and means the dashboard has real analysis ready the moment Management API data arrives. Docs grow with each milestone instead of being written at the end.

---

## 11. Main technical risks

| #   | Risk                                                                                                                                                                                                                                                                                                                                                                           | Impact                                                                              | Mitigation                                                                                                                                                                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Plan / access (confirmed blocker, 2026-12-12)**: Space Plugins can only be registered by Partner Portal users or organization members. The [pricing page](https://www.storyblok.com/pricing) lists Space Plugins only on Premium and Elite ("Not available" on Starter, Growth, Growth Plus). OAuth Scoped Grants are also plan-gated. A Partner Program request is pending. | Live Storyblok OAuth and in-iframe embedding cannot be exercised on a free account. | Proposed: build the OAuth flow exactly to the documented spec and test it against a local stand-in authorization server (a test double, clearly labelled, never a substitute in deployed code). Dev mode reads real Management API data with a Personal Access Token held only by the API. Verify live once access exists. Final choice pending with Rami. |
| 2   | **Third-party cookies in the iframe**: the Space App runs on our domain inside `app.storyblok.com`. Safari (ITP) and Chrome treat our cookie as third-party.                                                                                                                                                                                                                   | Login loop or "always logged out" in some browsers.                                 | `SameSite=None; Secure; Partitioned` (CHIPS), same as the official package. Test Safari + Chrome in M6. Fallback: App Bridge JWT sent as a header.                                                                                                                                                                                                         |
| 3   | **Scope not enforced**: the official package's source says Storyblok currently ignores `scope`.                                                                                                                                                                                                                                                                                | "read_content only" might be cosmetic.                                              | Request `read_content` anyway (least privilege by intent), and add a sandbox check in M6 that a write call is rejected. Document the result honestly. Our code never calls write endpoints regardless.                                                                                                                                                     |
| 4   | **Serverless state**: in-memory sessions break across Vercel instances.                                                                                                                                                                                                                                                                                                        | Random logouts, failed callbacks.                                                   | Redis from day one in deployed envs; memory store only in tests.                                                                                                                                                                                                                                                                                           |
| 5   | **Refresh races**: two parallel requests refresh the same token.                                                                                                                                                                                                                                                                                                               | Second refresh fails if refresh tokens rotate (**to verify**).                      | Per-session lock (`SET NX` in Redis) around refresh.                                                                                                                                                                                                                                                                                                       |
| 6   | **Region mismatch**: token and MAPI hosts differ per region (EU `api.` vs `mapi.`).                                                                                                                                                                                                                                                                                            | 401/404 on non-EU spaces.                                                           | Single tested region map + `@storyblok/region-helper`.                                                                                                                                                                                                                                                                                                     |
| 7   | **MAPI rate limits** (3 req/s on Starter) for space-wide audits.                                                                                                                                                                                                                                                                                                               | Slow or failing audits on bigger spaces.                                            | Large pages, sequential paging with throttle, exponential backoff on 429, short per-session cache of audit results.                                                                                                                                                                                                                                        |
| 8   | **Translation data shape** in MAPI responses is not yet verified.                                                                                                                                                                                                                                                                                                              | Missing-translation rule could be wrong.                                            | Inspect real MAPI JSON in M1/M4 and build fixtures from it.                                                                                                                                                                                                                                                                                                |
| 9   | **Preview token exposure**: the preview site ships the Preview token to the browser.                                                                                                                                                                                                                                                                                           | Anyone with the preview URL can read drafts.                                        | Separate preview domain, `noindex`, not linked publicly; mention in known limitations.                                                                                                                                                                                                                                                                     |
| 10  | **Version churn** (Nuxt 4, `@storyblok/nuxt` 11.x, `@nuxtjs/i18n` 10.x with v11 deprecation warnings).                                                                                                                                                                                                                                                                         | Breaking changes mid-project.                                                       | Pin exact versions in M0, Renovate later, read changelogs before upgrades.                                                                                                                                                                                                                                                                                 |
| 11  | **Local HTTPS**: `Secure`/`__Host-` cookies and the Storyblok iframe need HTTPS locally.                                                                                                                                                                                                                                                                                       | Auth cannot be tested on plain `localhost:3000`.                                    | mkcert or a tunnel; documented in M6.                                                                                                                                                                                                                                                                                                                      |

---

## 12. What you should be able to defend after Part 1

- Why three apps and not one Nuxt app with server routes (independent failure domains, the public site never holds editorial credentials, different rendering needs).
- Why the Space App and API share an origin (no CORS, simpler cookies).
- Why tokens live in Redis and not in a cookie or `localStorage` (XSS blast radius, token size, revocation).
- Why we wrote our own OAuth handler instead of using the official package, and what we gave up.
- What state, PKCE, and the space check each protect against, in one sentence each.
- Why the quality engine is a package with no I/O.

---

### Sources checked

- [Storyblok OAuth 2.0 Authorization Flow](https://www.storyblok.com/docs/plugins/oauth-authorization-flow)
- [Storyblok Space Plugins](https://www.storyblok.com/docs/plugins/space-plugins)
- [Storyblok App Bridge](https://www.storyblok.com/docs/plugins/app-bridge)
- [Storyblok OAuth Scoped Grants](https://www.storyblok.com/docs/plugins/oauth-scoped-grants)
- [App Extension Auth helper docs](https://www.storyblok.com/docs/libraries/js/app-extension-auth-helper) and the published `@storyblok/app-extension-auth@2.2.4` package source
- [Management API introduction](https://www.storyblok.com/docs/api/management)
- [@storyblok/nuxt SDK](https://www.storyblok.com/docs/libraries/js/nuxt-sdk)
- [Fastify on Vercel](https://vercel.com/docs/frameworks/backend/fastify)
- [@nuxtjs/i18n releases](https://github.com/nuxt-modules/i18n/releases)
