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
