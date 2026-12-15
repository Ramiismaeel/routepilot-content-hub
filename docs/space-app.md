# Space App: RoutePilot Editorial Health (apps/space-app)

Vue 3 + Vite + TypeScript SPA that Storyblok shows inside an iframe as a Space Plugin. It is **read-only**: it shows the content audit of the signed-in editor's space and never writes to Storyblok. It holds **no tokens**; the browser sends an HttpOnly session cookie to the API on the same origin.

## What it shows

| Feature                    | Where                                     | Data                                                            |
| -------------------------- | ----------------------------------------- | --------------------------------------------------------------- |
| Story count, status totals | `OverviewPanel.vue` (stat cards)          | `summary.totalStories`, `summary.byStatus`, `scope`             |
| Missing SEO metadata       | `OverviewPanel.vue`, "SEO metadata"       | `summary.storiesByRule` (stories) and `summary.byRule` (issues) |
| Missing translations       | `OverviewPanel.vue`, "Translations"       | same, rules `missing-translation`, `empty-translation`          |
| Incomplete content         | `OverviewPanel.vue`, "Incomplete content" | same, required fields, headings, images, alt text, extra h1     |
| Issues per language        | `OverviewPanel.vue`                       | `summary.byLocale`                                              |
| Search                     | `AuditFilters.vue`                        | `search` query (name or full slug), debounced                   |
| Filter by language, status | `AuditFilters.vue`                        | `locale`, `status` query                                        |
| Story list                 | `StoryTable.vue`, `PaginationBar.vue`     | `stories` + `meta`                                              |
| Validation details         | `StoryDetail.vue`                         | `GET /api/content-audit/:storyId`                               |

Every number comes from the API. The overview always covers the whole audited space; filters only change the list below it.

## Structure

```mermaid
flowchart TD
  App[App.vue: shell, sign-in state] -->|signed in| DV[DashboardView.vue: container]
  App --- US[auth/useSession.ts + auth/boot.ts]
  DV --- UCA[dashboard/useContentAudit.ts: filters, page, abort, debounce]
  DV --> OP[OverviewPanel.vue]
  DV --> AF[AuditFilters.vue]
  DV --> ST[StoryTable.vue]
  DV --> PB[components/PaginationBar.vue]
  DV --> SD[StoryDetail.vue]
  SD --- USA[dashboard/useStoryAudit.ts]
  UCA --> C[api/content.ts: URLs from the shared Zod schema]
  USA --> C
  US --> G
  C --> G[api/client.ts: getJson, ApiClientError]
  G -->|fetch, same origin, cookie| API[(apps/api)]
  OP --- L[dashboard/labels.ts + overview.ts: pure wording and grouping]
  SD --- L
```

| Layer        | Files                                                              | Rule                                                              |
| ------------ | ------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Data access  | `src/api/*`                                                        | Only place that calls `fetch`. Validates every response with Zod. |
| State        | `src/dashboard/use*.ts`, `src/auth/useSession.ts`                  | Composables; no Pinia (two screens, no shared global state).      |
| Pure logic   | `src/dashboard/labels.ts`, `overview.ts`                           | No Vue, no I/O; unit tested.                                      |
| Presentation | `src/components/*`, `src/dashboard/*.vue` (except `DashboardView`) | Props in, events out.                                             |
| Container    | `src/dashboard/DashboardView.vue`                                  | Wires composables to presentational components.                   |

## Request flow

```mermaid
sequenceDiagram
  participant E as Editor
  participant SPA as Space App
  participant API as apps/api

  E->>SPA: opens the plugin in Storyblok
  SPA->>API: GET /api/session
  API-->>SPA: 200 { user, space, roles }
  SPA->>API: GET /api/content-audit?page=1&perPage=25
  Note over SPA: after 4 s: explain that a first audit reads every story
  API-->>SPA: { summary, scope, stories } + meta
  E->>SPA: types "fleet" (debounced 400 ms)
  SPA->>API: abort previous request, GET ...&search=fleet
  E->>SPA: clicks a story
  SPA->>API: GET /api/content-audit/:storyId
  API-->>SPA: { issues, published, unpublishedChanges, updatedAt }
  alt any 401 (session expired)
    SPA->>SPA: useSession.handleUnauthenticated(): new login, or "cookie blocked" if it just tried
  end
```

## Loading and error states

- **First load:** "Auditing the space…"; after 4 s an explanation that a cold audit reads every story at about three per second.
- **Refresh (filter, page):** the old list stays visible and dims, "Updating…" is announced (`aria-live`).
- **Errors:** `describeError()` maps the error code to fixed text, never the server's message, and shows the request id for support. Retry is offered only where it can help (not for `FORBIDDEN`). `RATE_LIMITED` names the wait from `retry-after`.
- **Empty result:** "No stories match these filters" with "Clear filters".
- **401 anywhere:** the shell starts a new login, with the M6 login-loop guard.

| Error code            | Cause                                            | Shown as                 |
| --------------------- | ------------------------------------------------ | ------------------------ |
| `RATE_LIMITED`        | 20 audits/min per session                        | Too many requests        |
| `UPSTREAM_ERROR`      | Management API failed                            | Storyblok did not answer |
| `SERVICE_UNAVAILABLE` | Session store (Redis) unreachable (M9a)          | Service unavailable      |
| `FORBIDDEN`           | Role cannot read content                         | No access (no retry)     |
| `NETWORK_ERROR`       | No answer, or proxy/hosting error page (502/504) | API unreachable          |
| `INVALID_RESPONSE`    | Response does not match the shared schema        | App and API disagree     |

## Security notes

- No tokens in the browser. The Management API token stays in the server-side session (M6).
- `credentials: 'same-origin'`: the cookie never goes to another origin.
- Story names, slugs and messages from Storyblok are rendered with text interpolation only; there is no `v-html` anywhere in the app. A test renders a story named `<img src=x onerror=…>` and checks that no element is created.
- Error texts are fixed strings chosen by code, so a crafted upstream message cannot reach the UI.
- Query parameters are built with the API's own Zod schema, so the app cannot send a query the API would reject.
- Read-only: there is no button that changes content, so there is nothing to protect with CSRF beyond sign-out (M6 header).

## Run it locally

See [api.md, "Real data locally"](api.md#real-data-locally-dev-mode-with-a-personal-access-token): stand-in login + your real space through a Personal Access Token. Then `pnpm dev:space-app` and open http://localhost:5173. Outside Storyblok the app runs top-level; in development it skips the redirect to Storyblok.

## Tests

`pnpm --filter @routepilot/space-app test` (Vitest; component tests run in happy-dom):

| File                                | Covers                                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------------- |
| `api/client.test.ts`                | Envelope parsing, request id, `retry-after`, proxy errors, contract mismatch, abort |
| `api/content.test.ts`               | Query building through the shared schema, required `meta`, id guard                 |
| `api/describe-error.test.ts`        | Fixed texts, no server message, retry only when useful                              |
| `dashboard/overview.test.ts`        | Rule groups, locale rows, issue grouping, fixtures match the contract               |
| `dashboard/useContentAudit.test.ts` | Debounce, page reset, abort of stale requests, slow flag, 401, cleanup              |
| `dashboard/DashboardView.test.ts`   | Loading, error + retry, empty state, detail + focus, 401, XSS as text               |
| `auth/boot.test.ts`                 | M6 boot decisions                                                                   |

## Known limitations

- No "Open in Storyblok" link: the Space Plugin docs do not document an editor URL format or an App Bridge navigation call, so none is invented. To verify with real plugin access.
- No content type filter in the UI (the API supports `contentType`); the summary has no list of content types to offer.
- Filters are not kept in the URL; Storyblok owns the iframe URL and reloads start fresh.
- Labels are English only. Rule ids come from the API, so translating the dashboard is a change in `labels.ts` only.
- Real Storyblok iframe behaviour (sizing, third-party cookies) is verified only once plugin access exists (see oauth-flow.md, section 9).
