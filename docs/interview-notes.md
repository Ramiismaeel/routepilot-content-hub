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
