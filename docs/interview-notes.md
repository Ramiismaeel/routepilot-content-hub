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
