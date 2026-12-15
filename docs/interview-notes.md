# Interview notes

One entry per important decision, added as each milestone lands. Each entry answers the same seven questions so it can be rehearsed quickly.

---

## M0: Monorepo with pnpm workspaces, no Turborepo

1. **What:** One repo, `apps/*` (web, space-app, api), `packages/*` (shared contract), `tooling/tsconfig` (strict presets). Root scripts run each workspace's `lint`, `typecheck`, `test`, `build`.
2. **Why:** The three apps share a typed API contract and content-model types. One repo keeps them in one PR and one CI run.
3. **Alternatives:** Polyrepo; Turborepo or Nx on top of pnpm.
4. **Advantages:** Zero extra tooling, atomic changes across app and API, one lockfile.
5. **Disadvantages:** No task caching, so CI rebuilds everything; all apps share one dependency graph.
6. **Production improvement:** Add Turborepo remote caching once CI gets slow; per-app deploy filters so a docs change does not redeploy the API.
7. **Likely questions:** "How do you stop the web app importing API code?" (it has no dependency on it; workspace deps are explicit in each `package.json`). "Why not Nx?" (three apps do not justify its configuration cost).

## M0: Internal packages consumed as TypeScript source

1. **What:** `@routepilot/shared` has no build step; its `exports` points at `src/index.ts`, and consumers (Vite, tsx, Vitest, Nuxt) compile it.
2. **Why:** No watch process or stale `dist/` during development.
3. **Alternatives:** Build each package with `tsc`/`tsup` and publish `dist/`.
4. **Advantages:** Simple, instant feedback, go-to-definition lands in source.
5. **Disadvantages:** Every consumer must be able to compile TypeScript; relative imports use `.js` extensions so the same source works under both `NodeNext` and `Bundler` resolution.
6. **Production improvement:** Confirm the Vercel Fastify build bundles workspace sources (deployment milestone); fall back to a `tsup` build for `shared` if not.
7. **Likely questions:** "Why `.js` in a `.ts` import?" (NodeNext requires the runtime extension; TS maps it back to the `.ts` file).

## M0: TypeScript pinned to 6.0, not 7.0

1. **What:** `typescript ~6.0.3` everywhere.
2. **Why:** TS 7 is the latest release, but `typescript-eslint` 8.75 declares `typescript >=4.8.4 <6.1.0`. Pinning avoids an unsupported combination.
3. **Alternatives:** TS 7 with lint type-aware rules disabled.
4. **Advantages:** Every tool in the chain officially supports the version.
5. **Disadvantages:** Misses TS 7 compile-speed gains.
6. **Production improvement:** Renovate PR to TS 7 when the lint toolchain supports it.
7. **Likely questions:** "How do you decide when to upgrade a compiler?" (peer ranges, changelogs, CI green on a branch).

## M0: Centralised error envelope in the API

1. **What:** One Fastify error handler turns every error into `{ error: { code, message, requestId, details? } }`. `AppError` carries client-safe errors; anything else becomes `INTERNAL_ERROR` with the detail only in logs. Logger redacts `authorization`, `cookie`, `set-cookie`.
2. **Why:** The Space App can handle every failure with one code path, and internal messages (stack traces, upstream bodies, secrets) never leak.
3. **Alternatives:** Per-route try/catch; `@fastify/sensible` HTTP errors.
4. **Advantages:** Consistent contract, validated by the same Zod schema in tests and in the SPA.
5. **Disadvantages:** One more convention every contributor must follow.
6. **Production improvement:** Ship logs to a provider, alert on `INTERNAL_ERROR` rate, add error-code docs.
7. **Likely questions:** "Why is the request id in the response?" (support can correlate a user report with server logs without exposing internals). "Why register the handler on the root instead of as a plugin?" (Fastify encapsulation: a handler set inside a plugin only covers that plugin's routes).

## M0: Environment validated with Zod at boot

1. **What:** `loadEnv()` parses `process.env` once; invalid config throws listing variable names, never values.
2. **Why:** Fail fast at deploy time instead of on the first request that needs a missing secret.
3. **Alternatives:** `dotenv` with ad-hoc `process.env.X!` access; `@fastify/env`.
4. **Advantages:** Typed config object, defaults in one place, testable.
5. **Disadvantages:** Adds a boot step; schema must be kept in sync with `.env.example`.
6. **Production improvement:** Secrets from a manager (Vercel env, Doppler, Vault) with rotation.
7. **Likely questions:** "Why not read env vars where they are used?" (hidden dependencies, untyped strings, late failure).

---

## M1: Content model as code with `@storyblok/schema`

1. **What:** All blocks are defined in TypeScript (`packages/content-model/src`) with `defineBlock`/`defineField`/`defineSchema`, validated offline by `storyblok schema validate` in CI, pushed with `storyblok schema push`. The website's prop types are inferred from the same definitions (`BlockContent<typeof hero, AnyBlock>`).
2. **Why:** One source of truth for the CMS schema and the TypeScript types; schema changes are reviewed in pull requests like code.
3. **Alternatives:** Click the model together in the UI and `storyblok types generate` from the pulled JSON; hand-written interfaces.
4. **Advantages:** No drift between space and code, diffable history, CI catches broken allow lists and duplicate names, reproducible spaces (dev/staging/prod).
5. **Disadvantages:** `@storyblok/schema` 1.0 is new (May 2026); editors who change the model in the UI create drift that the next push would overwrite.
6. **Production improvement:** Lock block editing in the UI for non-developers, run `schema push --dry-run` in CI against a staging space, generate content migrations for breaking field changes (`--migrations`).
7. **Likely questions:** "What happens if you rename a field?" (`schema push` detects renames and can generate a content migration; without one, old content keeps the old key). "Why not generated types?" (generation is one-way from the space; defining in code makes the code the source of truth).

## M1: Field-level translation

1. **What:** One story per page, `en` default, `de` added; text fields marked translatable; `bloks` structure shared across languages.
2. **Why:** German and English pages have the same sections; one team edits both.
3. **Alternatives:** Folder-level (`/de`, `/en` trees), space-level (one space per market).
4. **Advantages:** No duplicated structure, translators see the source text side by side, one publish per page.
5. **Disadvantages:** Cannot have a different section order per language; translated slugs need an app.
6. **Production improvement:** Folder-level for market-specific landing pages only; translation workflow or AI translation with review.
7. **Likely questions:** "How does the Management API return translations?" (`field__i18n__de` keys next to the default value). "Which fields stay untranslated and why?" (names, emails, phone: same in every language; a unit test lists the exceptions explicitly).

## M1: SEO as plain fields, global settings as a story

1. **What:** Four SEO fields in an "SEO" tab on every routable content type; one `global_settings` story for navigation, footer and fallbacks.
2. **Why:** Works on any plan, translatable per field, auditable by our engine; one place to change navigation.
3. **Alternatives:** Storyblok SEO app field; datasources for navigation.
4. **Advantages:** No plugin dependency; fallbacks in code instead of duplicated content.
5. **Disadvantages:** No live SERP preview for editors (the SEO app has one).
6. **Production improvement:** Add a custom field plugin with a SERP preview that writes to the same plain fields.
7. **Likely questions:** "How do you stop editors forgetting the SEO title?" (fallback chain plus the quality dashboard flags it; making it required would block drafts).

## M1: References vs nested blocks

1. **What:** `case_study.products` and `article.related_articles` are reference fields (UUIDs); sections and items are nested.
2. **Why:** Products are their own stories with their own lifecycle; copying them into case studies would drift.
3. **Alternatives:** Nested product snapshot blocks; multilink fields.
4. **Advantages:** Single source of truth, smaller story JSON.
5. **Disadvantages:** Needs `resolve_relations` on fetch (and the Bridge needs it too for live preview); a deleted product leaves a dangling UUID.
6. **Production improvement:** The quality engine flags dangling references.
7. **Likely questions:** "Why not a multilink?" (a link only stores a URL target; a reference returns the full product content when resolved).

---

## M2: ISR in production, SSR without cache in preview

1. **What:** One Nuxt codebase, two builds. Production: published content, Public token, `routeRules: { '/**': { isr: 300 } }`. Preview: draft content, Preview token, no cache, Bridge enabled.
2. **Why:** Visitors get CDN-cached HTML; editors see drafts instantly in the Visual Editor.
3. **Alternatives:** Full SSG with rebuild on publish; plain SSR everywhere; one build that switches on `?_storyblok` query params.
4. **Advantages:** Fast and cheap for visitors, no rebuilds, drafts physically unreachable in production (Public token).
5. **Disadvantages:** Up to 5 minutes stale after publish; two deployments to configure.
6. **Production improvement:** Publish webhook → on-demand revalidation of the changed path; protect the preview deployment.
7. **Likely questions:** "Why not switch draft mode with a query param?" (anyone could append it; the token would need draft access in production). "What does ISR do on the first request?" (renders like SSR, then the CDN serves the cached copy and regenerates in the background after the TTL).

## M2: Own `useStory` instead of `useAsyncStoryblok`

1. **What:** A 40-line composable: `useAsyncData` + Storyblok client + Bridge registration, converting Storyblok errors with `createError`.
2. **Why:** The Storyblok client rejects with a plain object. In production SSR, Nuxt masks such "untrusted" errors to a generic 500 (only `createError` errors keep their status). A missing story would be a 404 in `nuxt dev` and a 500 in production. Found by reading Nuxt's `isUntrustedError` source.
3. **Alternatives:** The SDK composable plus a global error hook; `fetch` the CDA directly.
4. **Advantages:** Correct 404s for SEO, 502 for CMS outages, error pages are not served as normal cached pages.
5. **Disadvantages:** Own code to maintain instead of the SDK's.
6. **Production improvement:** Report this upstream to `@storyblok/nuxt`; monitor 502 rate.
7. **Likely questions:** "Why 502 and not 500?" (our server is fine, the upstream content source failed). "How does live preview still work?" (`useStoryblokBridge` replaces the story in the async data ref on editor input events).

## M2: Typed block components from the schema

1. **What:** Every Storyblok component uses `defineProps<{ blok: HeroBlok }>()`, types inferred from `@routepilot/content-model`. One deliberate cast (`asBlok`) bridges to the SDK's looser `SbBlokData`.
2. **Why:** A renamed or removed field breaks `pnpm typecheck`, not the live site.
3. **Alternatives:** `blok: any`; types generated from the space by the CLI.
4. **Advantages:** Autocomplete for content fields; nullable optional fields force templates to handle empty content.
5. **Disadvantages:** The SDK type and the schema type disagree on `null`, hence one cast.
6. **Production improvement:** Contribute stricter generics to the SDK so the cast disappears.
7. **Likely questions:** "How does `feature_grid` find `FeatureGrid.vue`?" (`StoryblokComponent` tries the name, the kebab-case and PascalCase variants against globally registered components from `app/storyblok`).

## M2: Presentation vs Storyblok adapters

1. **What:** `app/components` are plain UI (no Storyblok types beyond assets/links); `app/storyblok` maps block fields to those components; `app/utils` holds pure, unit-tested logic (links, SEO, slugs, errors, dates).
2. **Why:** UI stays reusable and testable; CMS changes stay in one layer.
3. **Alternatives:** Storyblok components that contain all markup.
4. **Advantages:** Swapping the CMS or redesigning touches one layer; utils tested without Nuxt.
5. **Disadvantages:** One more indirection per block.
6. **Production improvement:** Storybook for `app/components`; component tests with `@nuxt/test-utils`.
7. **Likely questions:** "Where would XSS come from here?" (only `v-html`; we use none, and rich text renders through `StoryblokRichText` as Vue nodes).

---

## M3: `prefix_except_default` routing, no browser-language redirect

1. **What:** `@nuxtjs/i18n` 10 with `/` for English and `/de/...` for German; `detectBrowserLanguage: false`.
2. **Why:** It is the URL shape the Storyblok Visual Editor uses for field-level translation (`/de/<full_slug>`), so preview works without configuration. Without redirects every URL has exactly one language, which keeps ISR caching and SEO simple.
3. **Alternatives:** `prefix` (`/en` and `/de`, symmetric but `/` needs a redirect); separate domains per country (`routepilot.de`); redirect by `Accept-Language`.
4. **Advantages:** Cacheable, crawlable, shareable URLs; the default locale keeps short URLs.
5. **Disadvantages:** German visitors land on English first unless search engines (via hreflang) send them to `/de`.
6. **Production improvement:** A dismissible "Diese Seite auf Deutsch?" hint based on `Accept-Language`, without redirecting; per-country domains if marketing needs them.
7. **Likely questions:** "Why not redirect German browsers?" (a redirect varies the response by header, which breaks shared caching and confuses crawlers). "How does Google find the German page?" (hreflang alternates on every page plus the language links).

## M3: Field-level translation for content, JSON files for UI strings

1. **What:** One story per page with translatable fields, fetched with `language=de`; labels and messages of the site itself in `i18n/locales/*.json`.
2. **Why:** RoutePilot has the same products and page structure in every market; editors translate text, not structure. UI strings change with code, so they live with the code.
3. **Alternatives:** Folder-level translation (separate story trees); space per market; UI strings in a Storyblok "dictionary" story or datasource.
4. **Advantages:** One source of truth per page; a new section appears in every language at once; automatic fallback to English per field.
5. **Disadvantages:** Pages cannot differ structurally per language (`bloks` are not translatable); partly English German pages are possible.
6. **Production improvement:** Editors' UI strings in a Storyblok datasource if marketing needs to change them; the M4 engine reports untranslated and empty-translated fields.
7. **Likely questions:** "What happens if a German field is empty?" (toggle off: English fallback; toggle on but empty: empty value, reported by M4). "When would you switch to folder-level?" (market-specific pages or campaigns).

## M3: hreflang and canonical from the i18n module

1. **What:** `useLocaleHead()` in the layout sets `<html lang>`, `hreflang` for each locale and `x-default`, the canonical link and `og:locale`; the M2 SEO composable no longer sets its own canonical.
2. **Why:** One source for URLs per locale avoids two conflicting canonical tags, and the module knows every route in every locale.
3. **Alternatives:** Build the tags by hand from the locale list.
4. **Advantages:** Correct absolute URLs from `baseUrl`, consistent with the language switcher.
5. **Disadvantages:** `baseUrl` is read at build time, so each deployment builds with its own `NUXT_PUBLIC_SITE_URL`.
6. **Production improvement:** Translated slugs (Growth plan) passed via `useSetI18nParams`; a sitemap with alternates.
7. **Likely questions:** "Why is the German canonical not the English URL?" (it is a translation, not a duplicate; each language version is canonical for itself and points to the others with hreflang).

## M4: Content quality engine as a pure package

1. **What:** `packages/content-quality`: functions that take a story (as the Management API returns it) plus the block definitions and return issues. No HTTP, no tokens, no Vue.
2. **Why:** The rules are the business logic of the dashboard. Keeping them free of I/O makes them testable with plain objects, reusable by the API (M7), a CLI or a CI check, and independent of the Space App UI.
3. **Alternatives:** Rules inside the API route handlers; checks in the Space App frontend; Storyblok's own required-field validation only.
4. **Advantages:** 42 fast unit tests without mocks; the API only fetches and paginates; the same engine could block a publish via a webhook later.
5. **Disadvantages:** Anything that needs other stories (broken references, duplicate slugs) can't be checked here and must live in the API.
6. **Production improvement:** Per-space rule configuration (severity, disabled rules); cross-story checks in the API; caching audits by `updated_at`.
7. **Likely questions:** "Why not check in the browser?" (the MAPI token must stay on the server, and the API can audit hundreds of stories once instead of per viewer). "How do you add a rule?" (one function in `rules/`, one test).

## M4: Rules driven by the schema, not hardcoded per component

1. **What:** Required, translatable and field types come from the content model (`@routepilot/content-model`) via `blockDefinitionsFromSchema`, which also accepts the Management API `/components` shape.
2. **Why:** The schema already says which fields are required and translatable; a second list in the engine would drift. A new block gets checked without touching the engine.
3. **Alternatives:** A hand-written rule list per content type; JSON Schema validation of the content.
4. **Advantages:** Single source of truth; works for components added in the Storyblok UI when M7 loads definitions from the space.
5. **Disadvantages:** Only rules the schema can express are generic; SEO and one-h1 are explicit rules with knowledge of field and component names.
6. **Production improvement:** Load definitions from the space in M7 and warn when they differ from the code.
7. **Likely questions:** "Why check required fields when Storyblok already does?" (Storyblok checks only at publish, per language, can be bypassed with "Publish anyway", and accepts whitespace; drafts are never checked).

## M4: Three translation states from real Management API data

1. **What:** For each translatable field and non-default locale: `translated` (`field__i18n__de` has a value), `translated-empty` (key present, empty) and `not-translated` (key absent). Verified against a real story export: the translate toggle off removes the key.
2. **Why:** They mean different things on the website. Not translated shows the English text (a warning); switched on but empty shows nothing (an error when the field is required).
3. **Alternatives:** Compare only the delivered (CDA) content per language, which hides the difference because fallback is already applied.
4. **Advantages:** Editors see exactly which German fields still show English and which are broken.
5. **Disadvantages:** Depends on a storage detail of the Management API; the fixture test fails loudly if Storyblok changes it.
6. **Production improvement:** Detect stale translations (default text changed after the translation) via story versions.
7. **Likely questions:** "How did you know how Storyblok stores the toggle?" (exported a real story with all three states and wrote fixture tests against it instead of guessing).

## M4: One h1 per page as a content rule

1. **What:** `extra-h1` warns when a page's hero is not the first block, when a page has a second hero, and when a product, case study or article has any hero (their templates render the h1).
2. **Why:** The schema can only whitelist blocks in a `bloks` field, not their position or count, so the rule has to run on the content.
3. **Alternatives:** A separate `hero` field outside `body`; a heading-level option on the hero.
4. **Advantages:** Editors keep a flexible body; SEO and accessibility problems become visible instead of silent.
5. **Disadvantages:** A warning, not a block; the template knowledge (which types render an h1) is duplicated in the rule.
6. **Production improvement:** Render the hero as h2 when it is not first, so the page stays correct even with the warning.
7. **Likely questions:** "Why not enforce it in the schema?" (`bloks` restrictions have no position rules; `maximum` limits total blocks, not per component).

## M5: Cross-cutting concerns as small Fastify plugins and hooks

1. **What:** Error handler, security headers, auth decorator and rate limit are registered on the root instance in `buildApp()`; each is a short function in `src/plugins/`.
2. **Why:** Every route gets the same envelope, headers and limits without repeating code, and `buildApp()` without `listen()` makes the whole stack testable with `app.inject()`.
3. **Alternatives:** Express middleware; NestJS guards and interceptors; per-route code.
4. **Advantages:** Explicit order, no framework magic; Fastify's hooks (`onRequest`, `preHandler`, `onSend`) map directly onto these concerns.
5. **Disadvantages:** Fastify's encapsulation means a plugin registered inside `register()` doesn't reach its siblings, so these are deliberately registered on the root (or wrapped with `fastify-plugin`).
6. **Production improvement:** OpenTelemetry tracing keyed by the same request id.
7. **Likely questions:** "Why does the client get `x-request-id`?" (support can find the exact log line from a screenshot of an error). "Why not trust an incoming request id?" (a client could inject misleading ids into the logs).

## M5: Validation with Zod `.parse()` in handlers

1. **What:** Shared Zod schemas (e.g. `paginationQuerySchema`) parse `request.query`/`params` inside the handler; a `ZodError` becomes `VALIDATION_ERROR` with `[{ path, message }]`.
2. **Why:** The same schema validates on the server and types the Space App's requests; no extra dependency.
3. **Alternatives:** Fastify JSON Schema validation; `fastify-type-provider-zod` (Zod schemas in the route definition, typed `request.query`).
4. **Advantages:** Simple and explicit; one source of truth in `packages/shared`.
5. **Disadvantages:** Validation runs in the handler instead of before it, and there is no generated OpenAPI document.
6. **Production improvement:** A type provider plus OpenAPI generation once there are more endpoints.
7. **Likely questions:** "Why reject `perPage=500` instead of clamping it?" (a silent clamp hides client bugs and makes `total`/pages inconsistent). "Why not return the invalid input?" (it may contain secrets and gets reflected back; path and message are enough).

## M5: Authentication hook point without fake users

1. **What:** `request.auth` (user and space, no tokens) defaults to `null`; `requireAuth` answers 401. `GET /api/session` is protected. Until M6 nothing sets `request.auth`, so it always returns 401.
2. **Why:** Handlers and the Space App can be written against the real contract now, without a mock login that might survive into production.
3. **Alternatives:** A dev-only fake user; JWT bearer tokens; `@fastify/auth`.
4. **Advantages:** Tokens never reach handlers; authorization later is "data of `request.auth.space.id` only".
5. **Disadvantages:** Nothing useful is visible in the browser until M6.
6. **Production improvement:** Roles from Storyblok `user_info` for per-feature permissions.
7. **Likely questions:** "Where does the token live?" (server-side session store, M6; handlers get a Management API client, not the token).

## M5: Rate limiting and log redaction

1. **What:** `@fastify/rate-limit` (per IP, 120/min, health excluded) answering `RATE_LIMITED` in the envelope with `retry-after`; Pino redacts auth headers and cookies by path and the OAuth `code`/`state` and token query parameters inside the URL.
2. **Why:** The API fronts a Storyblok API limited to a few requests per second, and an OAuth callback URL contains a single-use credential.
3. **Alternatives:** Limits only at the edge (Vercel firewall); logging without URLs.
4. **Advantages:** Abuse costs us nothing upstream; logs can be shared without leaking credentials. An integration test proves the secrets don't reach the log output.
5. **Disadvantages:** The in-memory counter is per serverless instance, so the effective limit is higher than configured; IP keys need `TRUST_PROXY` behind Vercel.
6. **Production improvement:** Redis-backed counters keyed by session; a separate stricter limit for `/api/auth/*`.
7. **Likely questions:** "Why can't Pino `redact` handle the URL?" (it removes object paths, not substrings). "What happens if `TRUST_PROXY` is wrong?" (false behind a proxy: all users share one limit; true without a proxy: clients can spoof `X-Forwarded-For`).

## M6: Own OAuth flow instead of `@storyblok/app-extension-auth`

1. **What:** Authorization Code + PKCE implemented in Fastify with `node:crypto` and `fetch` (about 900 lines with comments, across `adapters/storyblok-oauth`, `modules/auth`, `session/`), using the official `@storyblok/region-helper` for regions. Endpoints, parameters, `client_secret_post` and the 60 s refresh margin mirror the official package.
2. **Why:** The official package (2.2.4) requests `read_content write_content`, stores access and refresh tokens in a signed but not encrypted cookie, and its `authHandler` takes no storage adapter. The brief asks for `read_content` only and server-side tokens.
3. **Alternatives:** The official package as is; `openid-client` (what the official package uses inside); a hosted identity broker.
4. **Advantages:** Least privilege, tokens never leave the server, every line is explainable and tested.
5. **Disadvantages:** We own the security-critical code; Storyblok changes to the flow reach us by reading docs, not by a package update.
6. **Production improvement:** Track the official package's changelog; switch back if it gains a server-side adapter and a configurable scope.
7. **Likely questions:** "Why not just use the official package?" (scope and token storage, above). "What does `openid-client` give you that you lack?" (discovery and ID token validation; Storyblok is not OpenID Connect, so neither applies).

## M6: State and PKCE stored server-side behind a transaction cookie

1. **What:** `/api/auth/start` creates `state`, a PKCE verifier and a transaction id (all 256-bit random). State and verifier are encrypted into the store for 10 minutes; the browser gets only the transaction id (HttpOnly cookie). The callback reads and deletes the transaction in one step, compares `state` in constant time, and only then spends the code.
2. **Why:** `state` stops login CSRF (an attacker making the victim's browser finish the attacker's login). PKCE makes an intercepted code useless without the verifier. Single use stops replay of a callback URL.
3. **Alternatives:** `state` and verifier in the cookie itself (Storyblok's docs and the official package); a signed state that encodes the verifier.
4. **Advantages:** Nothing the browser stores is useful on its own; a stolen cookie without the matching callback is worthless, and vice versa.
5. **Disadvantages:** Needs shared storage between `/start` and `/callback` (Redis on serverless), one more moving part than a cookie.
6. **Production improvement:** Redis `GETDEL` for the single-use read; a tighter rate limit on `/api/auth/*`.
7. **Likely questions:** "Why do you need PKCE if you have a client secret?" (defence in depth, recommended for all clients by RFC 9700; also protects against code injection when the secret leaks). "What if the callback arrives without your cookie?" (never exchange an unrequested code; redirect home and start a proper login). "Why constant-time comparison?" (no timing side channel on the comparison).

## M6: Server-side session with an opaque cookie

1. **What:** After login, an 8-hour session record (user, space, roles, region, tokens) is AES-256-GCM encrypted and stored under `session:<sha256(id)>`; the browser holds only the random id in `rp_sid` (HttpOnly). A new id on every login, and the previous session is deleted.
2. **Why:** XSS in the Space App cannot steal a Storyblok token, because there is none in the browser. Logout really ends the session server-side.
3. **Alternatives:** Tokens in a signed or encrypted cookie (stateless, the official package's approach); a JWT for our own API.
4. **Advantages:** Instant revocation, tokens never on the wire to the browser, small cookie. Encryption plus hashed keys means a store dump yields neither tokens nor usable cookies; GCM's additional data stops records being swapped between keys.
5. **Disadvantages:** A store lookup on every request and a hard dependency on that store.
6. **Production improvement:** Redis store (M9), encryption key rotation with a key list, sessions removed when the app is uninstalled (webhook).
7. **Likely questions:** "Why encrypt if Redis is private?" (backups, dumps and admin consoles leak more often than servers). "Why not sign the cookie?" (the id is 256 random bits looked up server-side; a signature adds nothing). "What is session fixation?" (an attacker planting a known id before login; we always issue a fresh one).

## M6: Cookies that work inside the Storyblok iframe

1. **What:** On HTTPS, `__Host-rp_sid` / `__Host-rp_tx` with `Secure; HttpOnly; SameSite=None; Partitioned; Path=/`. On `http://localhost` (dev only), `rp_*` with `SameSite=Lax`. The Space App sends a top-level window to `app.storyblok.com/oauth/app_redirect`.
2. **Why:** Inside the iframe our cookies are third-party. `SameSite=None` lets the browser send them; `Partitioned` (CHIPS) keeps them allowed in Chrome by isolating them per top-level site.
3. **Alternatives:** Token in `sessionStorage` sent as a header (exposes it to XSS); Storage Access API prompts; App Bridge's signed JWT for identity.
4. **Advantages:** Same attributes as the official package, so the same browser support. `__Host-` blocks subdomain cookie injection.
5. **Disadvantages:** Safari blocks third-party cookies; the app detects the loop and explains it instead of redirecting forever. A cookie set top-level is not visible in the iframe partition, so a top-level callback costs one extra silent login inside the iframe.
6. **Production improvement:** Verify the iframe journey live; consider App Bridge for identity once it is stable.
7. **Likely questions:** "What does Partitioned change?" (the cookie jar is keyed by top-level site plus our site). "Why `SameSite=None` if it weakens CSRF protection?" (needed in the iframe; CSRF is handled by a custom header on state-changing requests).

## M6: Refresh with one request in flight per session

1. **What:** `getAccessContext()` refreshes when the token has under 60 s left. Concurrent callers share one refresh promise. A rotated refresh token replaces the old one. `invalid_grant` ends the session (401); network or 5xx keeps it (502).
2. **Why:** Parallel requests would otherwise refresh twice, and with rotation the second refresh would use a spent token and log the editor out.
3. **Alternatives:** Refresh on every request after expiry and retry on 401; a background job refreshing all sessions.
4. **Advantages:** Refresh happens only when a token is used; transient Storyblok outages don't log anyone out.
5. **Disadvantages:** The in-flight map works per process; several serverless instances can still race.
6. **Production improvement:** A Redis lock (`SET NX PX`) around refresh; metrics on refresh failures.
7. **Likely questions:** "How do you know a refresh token is dead vs Storyblok being down?" (400/401 from the token endpoint are definitive per RFC 6749 section 5.2; anything else is retryable). "Does refresh extend the session?" (no, the 8-hour limit is absolute).

## M6: Testing OAuth against a local stand-in authorization server

1. **What:** `apps/api/dev/oauth-stand-in.ts`, labelled "not Storyblok", implements authorize, token and user_info with real checks (client secret, exact redirect URI, PKCE S256, single-use expiring codes, refresh tokens, Bearer auth). Integration tests run the real API against it over HTTP; the same server powers a manual browser test. `STORYBLOK_OAUTH_ORIGIN_OVERRIDE` points the API at it and is refused in production.
2. **Why:** No Space Plugin access on a free account, and the brief forbids mock authentication. A stand-in that enforces the protocol tests our implementation, not a shortcut.
3. **Alternatives:** Mock `fetch` only (done too, for exact request shapes); a generic OAuth server (Keycloak, `oauth2-mock-server`); waiting for plugin access.
4. **Advantages:** Mutation-checked: breaking the verifier or the state check makes tests fail. No secrets needed in CI.
5. **Disadvantages:** It proves protocol conformance, not Storyblok's behaviour (consent screen, iframe, scope enforcement, rotation).
6. **Production improvement:** A live checklist run with real credentials (docs/oauth-flow.md, section 9), then a smoke test in a preview environment.
7. **Likely questions:** "Isn't this a mock?" (it is a second implementation of the server side of the protocol; the client code is the real one and nothing is bypassed). "How do you stop the override reaching production?" (env validation refuses it with `NODE_ENV=production`).

## M7: Official Management API client behind an own adapter

1. **What:** `apps/api/src/adapters/storyblok-mapi/client.ts` wraps `@storyblok/management-api-client` 1.0.0. The rest of the API sees a three-method `ManagementApi` interface (`listStories`, `listAllStories`, `getStory`) with Zod-validated results and `AppError` failures.
2. **Why:** The project rules prefer official SDKs. Unlike the OAuth package in M6, this one fits: it takes an OAuth token (sends `Bearer`) or a PAT (sends it raw), picks the regional host from the space id, paces requests with a token bucket and retries 429 with backoff and `Retry-After`. The adapter keeps that dependency in one file.
3. **Alternatives:** Plain `fetch` like the OAuth client; `storyblok-js-client` (built for the Delivery API); calling the SDK directly from routes.
4. **Advantages:** No hand-written rate limiter or retry loop; the header and region differences are handled by Storyblok's own code; tests swap the base URL for a local stub and exercise the real SDK over HTTP.
5. **Disadvantages:** A 1.0.0 package (released December 2026) with defaults made for scripts (12 retries, up to 20 s each), so they are overridden (2 retries, 5 s backoff, 15 s timeout). Its own types are not runtime checks, hence Zod on the fields we read.
6. **Production improvement:** A Redis-backed `RateLimiter` (the SDK accepts one) so all serverless instances share one budget.
7. **Likely questions:** "Why an adapter around an SDK?" (one place for error mapping and validation, and the routes don't depend on SDK types). "Why did you use the SDK here but not for OAuth?" (the OAuth package hardcodes scopes and stores tokens in a signed cookie; this one has no such trade-off).

## M7: One request per story, cached per story version

1. **What:** A space audit lists stories (100 per page), then fetches each story's content. Results are cached in memory under `(space, story id, updated_at)`, bounded LRU. `AUDIT_MAX_STORIES` (300) caps one audit; the response says `truncated` when hit.
2. **Why:** The Management API list endpoint returns stories without `content` (documented). Auditing needs the content. `updated_at` changes on every save, so a cached audit can never be stale.
3. **Alternatives:** Content Delivery API with a preview token (one request per 100 stories, but needs a token the OAuth grant doesn't give, and is a different permission model); `with_summary` (only a summary); a background job.
4. **Advantages:** Second and later audits cost only the list pages. No invalidation logic.
5. **Disadvantages:** The first audit of a large space is slow: 300 stories at 3 requests/s is about 100 s, near serverless time limits. The cache is per instance and is lost on cold starts.
6. **Production improvement:** Storyblok webhooks (story published, saved, deleted) feed a queue; a worker audits changed stories and stores results in Redis; the endpoint only reads. The dashboard is then instant and the MAPI budget is spent once per change.
7. **Likely questions:** "Isn't a cache shared between users a data leak?" (results are only served for ids the current user's own list request returned, and keys include the space). "What if rules change?" (deploying restarts the process; with Redis, put a rules version in the key).

## M7: Respecting the Management API rate limit

1. **What:** One rate limiter per space for the whole process (`MAPI_REQUESTS_PER_SECOND`, default 3, max 6), at most that many story requests in flight, two retries on 429, then `RATE_LIMITED`. `/api/content-audit` has its own per-session limit (20/min) on top of the global one.
2. **Why:** Storyblok allows 3 requests/s on Starter and 6 on paid plans. One editor's dashboard should not exhaust the budget other tools (or other editors) in the same space need.
3. **Alternatives:** Per-request limiters (useless: every request would start with a full budget); no proactive limiting, only reacting to 429.
4. **Advantages:** Throttling happens before Storyblok has to say no; the limiter adapts down after a 429 and recovers.
5. **Disadvantages:** Per-space sharing is conservative: Storyblok limits per token, so two editors could go faster than we let them. Per-process only.
6. **Production improvement:** Shared limiter in Redis; queue-based audits (see above) make the request path cheap anyway.
7. **Likely questions:** "Why limit per space and not per token?" (simpler, safe in dev mode where everyone uses the same PAT, and the dashboard isn't latency-critical). "What does the client see on 429?" (`RATE_LIMITED` with a retry message; the API itself also sends `retry-after` for its own limit).

## M7: Dev mode with a Personal Access Token, behind a real login

1. **What:** With `STORYBLOK_PERSONAL_ACCESS_TOKEN` set (refused when `NODE_ENV=production`), the Management API calls use that PAT instead of the editor's OAuth token. The login still runs (through the stand-in), the session is still required and refreshed; only the credential sent to Storyblok changes. The space always comes from the session.
2. **Why:** A free plan cannot register an OAuth app, but the dashboard must show real data, and the brief forbids mock authentication.
3. **Alternatives:** Skip auth in dev (a mock login, forbidden); fixtures only (no real data); a PAT in the Space App (a secret in the browser).
4. **Advantages:** Same code path as production except one branch; real content from Rami's space; the PAT never leaves the API.
5. **Disadvantages:** A PAT acts with its owner's full rights, not the signed-in editor's role, so permission behaviour is not tested in dev.
6. **Production improvement:** Remove the branch once real OAuth credentials exist, or keep it only in a dev build.
7. **Likely questions:** "How do you make sure this never runs in production?" (env validation refuses it, a boot warning is logged, and the test suite checks both). "Why is the PAT sent without `Bearer`?" (Storyblok expects the raw PAT; the SDK handles the difference).

## M7: Treating Storyblok's responses as untrusted input

1. **What:** Zod validates the fields we read from every MAPI response. A failure becomes `UPSTREAM_ERROR` 502, never a `ZodError`. Storyblok status codes map to our own codes and messages; Storyblok's body is never echoed.
2. **Why:** The central error handler turns a `ZodError` into 400 `VALIDATION_ERROR`, which would blame the client for Storyblok's response. And error bodies could contain details we don't want to forward.
3. **Alternatives:** Trust the SDK's TypeScript types (compile time only); pass Storyblok errors through.
4. **Advantages:** A changed API shape fails loudly with a path list in the log, not as `undefined` deep in the audit engine.
5. **Disadvantages:** Schemas to maintain alongside the SDK's types.
6. **Production improvement:** Alerting on `UPSTREAM_ERROR` rates; contract tests against a real space in a nightly job.
7. **Likely questions:** "Why both SDK types and Zod?" (types describe what should arrive, Zod checks what did). "Why does 401 from Storyblok mean 401 for us?" (the token was revoked, e.g. app uninstalled; the Space App starts a new login).

## M7: Locale-aware audit filters and an unfiltered summary

1. **What:** `GET /api/content-audit` returns the summary of the whole space plus a filtered, paginated list. With `locale=de`, every story is re-evaluated with only German issues and issues that apply to all locales, so its status means "in German". Unknown locales are rejected before any Storyblok request. Order: incomplete first, then most errors.
2. **Why:** The dashboard's overview numbers should not jump when a filter changes; the list should answer the editor's actual question ("what is incomplete in German?").
3. **Alternatives:** Filter on the raw status (a story incomplete only in English would show up under German); server-side search through MAPI `search` (would need a separate audit per search).
4. **Advantages:** One cached audit serves every filter combination; filtering is a pure, unit-tested function.
5. **Disadvantages:** Filtering and paging in memory needs the full audit first.
6. **Production improvement:** With pre-computed audits in Redis, filter in the store (or a database) instead of in memory.
7. **Likely questions:** "Why does `meta.total` differ from `summary.totalStories`?" (one counts the filtered list, the other the space). "Where is the contract defined?" (`packages/shared/src/content.ts`; the API assigns engine results to those types, so drift is a compile error).

---

## M8: Tailwind instead of the Storyblok design system

1. **What:** The Space App uses Tailwind 4 with the same tokens as `apps/web`, not `@storyblok/design-system`.
2. **Why:** The Space Plugin docs recommend the design system for Vue 3, but its npm `latest` tag is a `4.0.0` beta (checked 2026-12-15) and the stable 3.x line has a different API, so building on it now means a migration soon. Tailwind is already in the monorepo.
3. **Alternatives:** `@storyblok/design-system` 3.x (stable, older API) or the 4.0 beta; plain CSS.
4. **Advantages:** One styling tool across the repo, small bundle (4.5 KB CSS gzip), no beta dependency.
5. **Disadvantages:** The app looks like RoutePilot, not like native Storyblok UI.
6. **Production improvement:** Switch to the design system once 4.0 is stable, if editors should get a native look.
7. **Likely questions:** "Why not follow Storyblok's recommendation?" (I did check it; the timing of a major version made it a worse trade-off today, and the presentational components are small enough to swap).

## M8: Composables instead of Pinia, container and presentational components

1. **What:** `useContentAudit` (filters, page, data, loading, error) and `useStoryAudit` (one story) hold the state; `DashboardView.vue` is the only container; `OverviewPanel`, `AuditFilters`, `StoryTable`, `StoryDetail` get props and emit events. Wording and grouping live in pure modules (`labels.ts`, `overview.ts`).
2. **Why:** Two screens with no state shared across routes; a store adds ceremony without a second consumer.
3. **Alternatives:** Pinia store; vue-router with a detail route; TanStack Query for caching.
4. **Advantages:** Each piece is testable alone (composables in an `effectScope` with fake timers, components with injected loaders).
5. **Disadvantages:** No cross-view cache; reopening a story fetches it again (one MAPI request).
6. **Production improvement:** Pinia or TanStack Query once there are more views (e.g. a write action that must invalidate the list).
7. **Likely questions:** "How do you test a composable?" (run it inside `effectScope()`, stop the scope to test cleanup). "Why inject the loader as a prop?" (a test seam without module mocking; production uses the default).

## M8: Debounced search and aborting stale requests

1. **What:** Search waits 400 ms after the last keystroke; select filters apply at once and reset to page 1. Every new request aborts the one in flight (`AbortController`), and an aborted answer is ignored.
2. **Why:** `/api/content-audit` is limited to 20 requests per minute per session because a cold audit costs one MAPI request per story. Without debounce, typing a word would spend the budget. Without abort, a slow old answer could overwrite a newer one (race condition).
3. **Alternatives:** Search on Enter only; client-side filtering of a full list.
4. **Advantages:** Responsive, and stays within the API's limits; the old list stays visible while the next one loads.
5. **Disadvantages:** 400 ms delay before results; aborting the browser request does not stop the server's work.
6. **Production improvement:** Pass the abort to the API (Fastify `request.raw` close) so it stops fetching stories; pre-computed audits make every request cheap.
7. **Likely questions:** "What happens if two responses arrive out of order?" (only the latest controller's result is applied). "Why not cancel on the server?" (possible, but cached audits make it cheap; listed as an improvement).

## M8: Shared Zod contract on the client too

1. **What:** `getJson(path, schema)` validates every response with the schemas in `packages/shared`; the audit URL is built by parsing the query with the API's own `contentAuditQuerySchema`. A missing `meta` or an unknown rule id is `INVALID_RESPONSE`, not a crash deep in a template.
2. **Why:** The API is a separate deployment; a version mismatch should show a clear message, not `undefined` in the UI.
3. **Alternatives:** Trust TypeScript types only; generate a client from OpenAPI.
4. **Advantages:** One definition for producer and consumer; runtime protection at the boundary.
5. **Disadvantages:** Zod in the browser bundle (the app is 62 KB JS gzip in total).
6. **Production improvement:** Report `INVALID_RESPONSE` to error tracking with the path; OpenAPI generated from the same schemas for external consumers.
7. **Likely questions:** "Isn't validating your own API redundant?" (types disappear at runtime; deployments drift).

## M8: Stories per rule in the summary

1. **What:** The engine's summary gained `storiesByRule` next to `byRule`. The dashboard shows "20 stories (40)": stories affected, then issues.
2. **Why:** `byRule` counts issues, and SEO and translation issues are per language, so "40 missing SEO titles" meant 20 stories. Editors plan work per story. The union across rules ("stories missing any SEO field") is not derivable from per-rule counts, so the UI shows each rule.
3. **Alternatives:** Compute in the UI (impossible: the UI only has one page of stories); count per category on the server.
4. **Advantages:** Honest numbers, still computed from the audits, never stored.
5. **Disadvantages:** One more field in the contract.
6. **Production improvement:** Per-category story counts if editors want a single "SEO" number.
7. **Likely questions:** "Why not compute it from the list?" (the list is filtered and paginated; the summary covers the whole space).

## M8: Error UX without leaking server text

1. **What:** `describeError()` maps each code to a fixed title, explanation and whether "Try again" makes sense; it shows the request id, never the server message. A non-envelope 5xx (proxy, hosting timeout) becomes `NETWORK_ERROR`; a 401 from any call goes to the shell's login with the M6 loop guard.
2. **Why:** Editors need to know what to do, support needs the request id, and an attacker-influenced string should never reach the page.
3. **Alternatives:** Show `error.message` from the API; one generic error.
4. **Advantages:** Predictable texts, tested per code.
5. **Disadvantages:** New server codes need a new mapping (TypeScript enforces the switch is exhaustive).
6. **Production improvement:** Error tracking (Sentry) with the request id as a tag.
7. **Likely questions:** "Why is there no `v-html`?" (text interpolation escapes everything; a test renders a story named like an XSS payload).

## M9a: Redis session store with one contract for both stores

1. **What:** `RedisStore` (`redis` 6.4, TCP, `REDIS_URL`) implements the same `KeyValueStore` as `MemoryStore`. One test file runs the same contract against both (expiry, single-use `take` under concurrency, `setIfAbsent` with four concurrent callers, compare-and-delete); the Redis half runs against a real Redis (service container in CI). Production refuses to start without `REDIS_URL` or with plain `redis://`.
2. **Why:** Vercel functions share no memory: a login started on one instance must be found by the callback on another. A contract test proves the in-memory store used in the other tests behaves like production. It found a real bug: `MemoryStore.take()` awaited between read and delete, so two concurrent takes could both get the OAuth transaction.
3. **Alternatives:** `@upstash/redis` over HTTP; `ioredis`; a database table; Vercel's own key-value products.
4. **Advantages:** Works with any Redis (Upstash, Redis Cloud, local container), testable in CI, `GETDEL` and `SET NX` are atomic by design.
5. **Disadvantages:** A TCP connection per function instance (fine with Fluid compute, but a cold start pays the TLS handshake); Redis becomes a hard dependency (503 when down).
6. **Production improvement:** Key rotation for `SESSION_ENCRYPTION_KEY` (decrypt with a list, encrypt with the newest); alerting on `/api/health/ready`; HTTP client if the API ever moves to the edge runtime.
7. **Likely questions:** "Why not keep sessions in a signed cookie?" (tokens in the browser, no server-side revocation, cookie size). "What happens when Redis is down?" (503 within about 2 s, liveness stays green, readiness red; connection retried by the next request). "Why hash keys if values are encrypted?" (a key listing must not yield usable session ids).

## M9a: Token refresh across serverless instances

```mermaid
sequenceDiagram
  participant A as Instance A
  participant B as Instance B
  participant R as Redis
  participant S as Storyblok
  A->>R: SET refresh_lock:<h> ownerA NX EX 15
  R-->>A: OK (lock taken)
  B->>R: SET refresh_lock:<h> ownerB NX EX 15
  R-->>B: nil (someone else refreshes)
  A->>R: GET session (re-read: maybe already fresh)
  A->>S: POST /oauth/token (refresh_token)
  S-->>A: new access + refresh token
  A->>R: SET session (encrypted)
  A->>R: EVAL compare-and-delete lock (only if ownerA)
  loop every 100 ms, up to 5 s
    B->>R: GET session
  end
  R-->>B: new token: use it, no second refresh
```

1. **What:** Two levels. In one process, concurrent requests share one promise (M6). Across instances, the refresh runs under `SET NX EX` with a random owner value, released by a Lua compare-and-delete. Waiters poll the session; after 5 s without a new token they answer 502 and keep the session.
2. **Why:** If Storyblok rotates refresh tokens, a second refresh spends an already-used token, gets `invalid_grant`, and the session is deleted: a random logout. The test runs two `AuthService` instances on one store against the stand-in with rotation on, and checks there is exactly one refresh.
3. **Alternatives:** Redlock (several Redis nodes); refresh proactively in a background job; accept occasional logouts.
4. **Advantages:** One Redis command to lock, safe release, no extra infrastructure; the lock TTL (15 s) is longer than the OAuth timeout (10 s), so it does not expire while its holder still waits.
5. **Disadvantages:** Polling adds up to 100 ms latency for waiting requests; a crashed holder blocks refresh for up to 15 s (then the next request takes over).
6. **Production improvement:** Pub/sub notification instead of polling; metrics on lock waits; verify whether Storyblok rotates refresh tokens at all (still on the live checklist).
7. **Likely questions:** "Why compare-and-delete and not DEL?" (if the holder was slower than the TTL, another instance owns the lock now). "Why re-read the session after taking the lock?" (another instance may have refreshed between our read and our lock; refreshing with the old refresh token would fail).

## M9a: One editorial deployment serving the Space App and the API

1. **What:** The `editorial` Vercel project (root `apps/api`) is one Fastify function. It serves `/api/*` and the three files of the built Space App, which are embedded into the bundle at build time. The document gets `Content-Security-Policy` with `frame-ancestors https://app.storyblok.com`; hashed assets are cached for a year.
2. **Why:** The Space App and API share a Zod contract, so they must be released together; one deployment makes a version mismatch impossible, including after a rollback. Same origin without a proxy: first-party cookies, correct client IP, no CORS. Headers live in code and are tested. Checked in Chromium: the app runs under the CSP inside a frame whose parent is `https://app.storyblok.com`, and framing from another origin is blocked.
3. **Alternatives:** Static Space App project with a rewrite to the API project (the Part 1 plan); `@fastify/static` reading files from disk; API on a container host.
4. **Advantages:** Atomic deploys and rollbacks, one domain to configure in Storyblok, CSP without `unsafe-inline`.
5. **Disadvantages:** Static files go through a function on the first request (then the CDN caches the hashed ones); the bundle grows by the app size (about 200 KB raw).
6. **Production improvement:** If the app grows (images, many chunks), move static files to the CDN and keep only the document dynamic, or use Vercel's Build Output API to emit both.
7. **Likely questions:** "Why not `@fastify/static`?" (files on disk are not traced into the function automatically, and a `functions.includeFiles` pattern was rejected for this zero-config builder in a local `vercel build`). "How do you set CSP for an iframe app?" (`frame-ancestors` lists who may embed it; `X-Frame-Options` cannot express an allow-list).

## M9a: Bundling the API with esbuild before Vercel builds it

1. **What:** `apps/api/scripts/build.mjs` bundles `src/server.ts` into `dist/server.mjs`: workspace packages inlined, npm packages external (Vercel traces them). `vercel.json` points the Fastify builder at `dist`.
2. **Why:** Verified with a local `vercel build`: the builder picks the first of `app/index/server` and `src/app/index/server` that imports `fastify`, which was our `src/app.ts` (no `listen`); it type-checks with its own settings and failed on code our `tsc` accepts; and it does not bundle, while the workspace packages are TypeScript source.
3. **Alternatives:** Rename files to dodge detection and let Vercel compile; compile packages to JS with `tsc` project references; tsdown/tsup.
4. **Advantages:** The deployed artifact is exactly what CI builds; one file plus traced `node_modules`; can be run locally with `node dist/server.mjs`.
5. **Disadvantages:** A build script to maintain; source maps needed for readable stack traces (`NODE_OPTIONS=--enable-source-maps`).
6. **Production improvement:** Build once in CI and deploy that artifact (today `vercel build` rebuilds in the deploy job from the same commit).
7. **Likely questions:** "Why not bundle `fastify` too?" (Vercel's detection looks for the import; tracing keeps `node_modules` intact; pino's worker-based transports dislike bundling).

## M9a: Deploying from GitHub Actions, environments enforced by config

1. **What:** `deploy.yml` runs after CI succeeds on `main`, checks out the tested commit, and runs `vercel pull/build/deploy --prebuilt --prod` for `web`, `web-preview` and `editorial` (Git-triggered Vercel deployments are off). Off until `DEPLOY_ENABLED=true`; secrets in a GitHub `production` environment; smoke test against `/api/health/ready`. The env schema refuses unsafe production settings; the preview website sends `X-Robots-Tag: noindex`.
2. **Why:** Nothing ships that did not pass lint, typecheck, tests (with a real Redis) and the production builds. Misconfiguration fails at boot with the variable name, not at the first login.
3. **Alternatives:** Vercel Git integration (simpler, gives PR previews, but deploys in parallel to CI); a deploy action from the marketplace.
4. **Advantages:** One gate for everything, approval possible via GitHub environments, three projects deployed from one workflow.
5. **Disadvantages:** No automatic preview per PR; two places to look at (Actions and Vercel).
6. **Production improvement:** Preview deployments for the website on PRs (with Storyblok's Preview token); Playwright E2E against the preview URL before promoting (M9b).
7. **Likely questions:** "Liveness vs readiness?" (`/api/health` says the process runs, `/api/health/ready` says it can serve logins; a Redis outage must not make a platform restart a healthy process). "How do you keep preview from leaking drafts?" (separate project and token, `noindex`, not linked anywhere).
