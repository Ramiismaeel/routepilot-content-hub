# RoutePilot Content Hub

A multilingual Nuxt marketing website for a fictional European logistics company, plus **RoutePilot Editorial Health**, a Storyblok Space App backed by a Fastify API that audits content quality through the Storyblok Management API.

Portfolio project. Work happens in milestones; see [docs/architecture.md](docs/architecture.md) for the architecture, implementation sequence and known risks.

| Path             | What it is                                                                             |
| ---------------- | -------------------------------------------------------------------------------------- |
| `apps/web`       | Nuxt 4 public website (Storyblok, Visual Editor, i18n)                                 |
| `apps/space-app` | Vue 3 + Vite SPA embedded in Storyblok                                                 |
| `apps/api`       | Fastify + TypeScript backend (OAuth, Management API, audits)                           |
| `packages/*`     | Shared Zod contract, content model types, content quality engine                       |
| `docs/`          | Architecture, Storyblok setup, OAuth flow, API, Space App, deployment, interview notes |

The full README (setup, OAuth, security, testing, deployment) is written as the milestones land.

## Getting started

Requirements: Node 22 (`.nvmrc`), pnpm 10 (`corepack enable`).

```bash
pnpm install
pnpm dev:api         # Fastify on http://localhost:3001 (GET /api/health)
pnpm dev:space-app   # Vite on http://localhost:5173, proxies /api to the API
pnpm dev:web         # Nuxt on http://localhost:3000
```

Quality gates (the same ones CI runs):

```bash
pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build
```
