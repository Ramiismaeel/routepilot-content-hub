# Public website (Part 3 / M2)

`apps/web` is a Nuxt 4 site that renders Storyblok stories with `@storyblok/nuxt` 11, Tailwind CSS 4 and Nuxt Image.

## Run it locally

```bash
cp .env.example apps/web/.env   # keep only the apps/web section, add your Preview token
pnpm --filter @routepilot/web dev:https   # https://localhost:3000 (self-signed certificate)
```

HTTPS is needed because the Visual Editor runs on `https://app.storyblok.com` and browsers block an `http://` iframe inside an `https://` page.

### Connect the Visual Editor

1. Open `https://localhost:3000` once in the browser and accept the self-signed certificate.
2. Storyblok → **Settings → Visual Editor** → set the preview URL to `https://localhost:3000/`.
3. Open the `home` story. The Visual Editor loads `https://localhost:3000/home`; clicking a block selects it (`v-editable`), typing updates the page live (Bridge).

## How a request is rendered

```mermaid
sequenceDiagram
  participant B as Browser / Visual Editor
  participant N as Nuxt (SSR)
  participant C as Storyblok CDA
  B->>N: GET /products/fleet-manager
  N->>C: cdn/stories/products/fleet-manager (version, resolve_relations)
  C-->>N: story JSON (content.component = "product")
  N->>N: StoryblokComponent -> storyblok/Product.vue -> nested sections
  N-->>B: HTML + payload
  Note over B: Preview build inside the editor only:<br/>Bridge loads, editor input events replace the story client-side
```

- `pages/[...slug].vue` renders any story; the content type decides the component (`product` → `storyblok/Product.vue`). `feature_grid` resolves to `FeatureGrid.vue`.
- `pages/products|case-studies|articles/index.vue` list a folder via `cdn/stories?starts_with=...&content_type=...`.
- `layouts/default.vue` reads header/footer from `global/settings`.

## Preview vs production

|                          | Production build                            | Preview build                      |
| ------------------------ | ------------------------------------------- | ---------------------------------- |
| `NUXT_PUBLIC_IS_PREVIEW` | `false`                                     | `true`                             |
| Token                    | Public (published only)                     | Preview (draft + published)        |
| `version`                | `published`                                 | `draft`                            |
| Cache                    | ISR, 5 minutes (`routeRules: { isr: 300 }`) | none                               |
| Bridge / live editing    | off                                         | on, only inside the Visual Editor  |
| `frame-ancestors`        | `'self'`                                    | `'self' https://app.storyblok.com` |
| `/global/settings`       | 404                                         | header/footer preview              |

Even if someone forces `version=draft` against production, the Public token cannot read drafts: the separation is enforced by Storyblok, not only by our code.

## Rendering strategy: SSR, SSG or ISR?

| Strategy                                           | What happens                                                           | Fit for RoutePilot                                                                 |
| -------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| SSG (prerender at build)                           | All HTML built once                                                    | Every publish needs a rebuild; fine for tiny sites, slow feedback for editors      |
| SSR (render per request)                           | Fresh HTML every request                                               | Always current, but every visitor waits for Storyblok and pays compute             |
| **ISR** (SSR + CDN cache, background regeneration) | First request renders, CDN serves cached HTML, regenerates after 5 min | **Chosen for production**: CDN speed, content at most 5 minutes stale, no rebuilds |
| SSR, no cache                                      |                                                                        | **Chosen for preview**: editors must see drafts instantly                          |

Next step (later milestone): a Storyblok publish webhook that purges the changed path, so the 5-minute window becomes "seconds after publish".

## Error and loading states

- Missing story → **404** page; Storyblok unreachable or misconfigured → **502** page. Neither is cached as a normal page.
- Global settings failing does not break pages: header and footer fall back to the site name.
- Client-side navigation shows `<NuxtLoadingIndicator>` while the next page's data loads.

## Images

`AssetImage.vue` renders Storyblok assets through Nuxt Image's `storyblok` provider: the Storyblok image service resizes and converts to WebP per `sizes` breakpoint. Hero/cover images use `priority` (eager + `fetchpriority="high"`) for LCP; everything else lazy-loads.

## Known limitations

- **One `<h1>` per page is a content rule, not a schema rule.** `hero` renders the page's `<h1>`, but the M1 schema allows a hero anywhere in any `body`, including a product's body, which already has its own `<h1>`. Storyblok cannot express "first block only", so the M4 quality engine reports it instead.
- **UI strings are English** until M3 moves them into locale files.
- **Listing pages load at most 100 stories** (the Content Delivery API page size). Pagination is added when a folder can realistically outgrow it.
- **Components and composables have no unit tests.** They need a Nuxt runtime and are covered by Playwright E2E in M9.
