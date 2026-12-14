# Storyblok setup and content model (Part 2 / M1)

The content model is defined **as code** in `packages/content-model/src/` with the official `@storyblok/schema` package, and pushed to the space with the Storyblok CLI. This document explains the model, the modelling decisions, and how to create it either with the CLI or by hand in the Storyblok UI.

> Verified 2026-12-12 against: [@storyblok/schema docs](https://www.storyblok.com/docs/libraries/js/schema), `storyblok` CLI 4.31.1 (`schema validate` / `schema push --help`), [field types](https://www.storyblok.com/docs/api/management/components/possible-field-types), [field object](https://www.storyblok.com/docs/api/management/components/the-component-schema-field-object), [internationalization](https://www.storyblok.com/docs/concepts/internationalization), [MAPI i18n for stories](https://www.storyblok.com/docs/api/management/stories/internationalization-for-stories).

---

## 1. Overview

```mermaid
flowchart TB
  subgraph CT["Content types (one per story)"]
    page[page]
    product[product]
    case_study[case_study]
    article[article]
    global_settings[global_settings]
  end

  subgraph S["Sections (allowed in every body)"]
    hero
    feature_grid
    testimonial
    cta
    rich_text_section
    image_section
    statistics_section
  end

  subgraph I["Items (only inside one parent)"]
    feature_item
    statistic_item
    nav_link
  end

  page -- body --> S
  product -- body --> S
  case_study -- body --> S
  product -- key_features --> feature_item
  feature_grid -- items --> feature_item
  statistics_section -- stats --> statistic_item
  global_settings -- main/footer_navigation --> nav_link
  case_study -. products reference .-> product
  article -. related_articles reference .-> article
```

Solid arrows are **nesting** (the child's data is stored inside the parent story). Dotted arrows are **references** (only the other story's UUID is stored; the website resolves it at fetch time).

### Space structure (stories and folders)

| Path              | Content type                      | Notes                                                       |
| ----------------- | --------------------------------- | ----------------------------------------------------------- |
| `home`            | page                              | Root of the site                                            |
| `contact`         | page                              | Contact page built from sections                            |
| `products/`       | folder, default type `product`    | One story per product. Listing rendered by the website (M2) |
| `case-studies/`   | folder, default type `case_study` |                                                             |
| `articles/`       | folder, default type `article`    |                                                             |
| `global/settings` | global_settings                   | Exactly one story. Never routed by the website              |

---

## 2. Content types

All routable content types share four **SEO fields** in an "SEO" tab: `seo_title` (text, translatable, max 70), `seo_description` (textarea, translatable, max 170), `og_image` (asset, images), `noindex` (boolean).

### page

| Field      | Type  | Rules                                                                                              |
| ---------- | ----- | -------------------------------------------------------------------------------------------------- |
| `body`     | bloks | Allows: hero, feature_grid, testimonial, cta, rich_text_section, image_section, statistics_section |
| SEO fields |       | see above                                                                                          |

### product

| Field          | Type     | Rules                                                                    |
| -------------- | -------- | ------------------------------------------------------------------------ |
| `name`         | text     | required, translatable, max 60                                           |
| `tagline`      | text     | translatable, max 120                                                    |
| `summary`      | textarea | required, translatable, max 300. Card text and fallback meta description |
| `image`        | asset    | required, images                                                         |
| `category`     | option   | required: route_optimisation, fleet_management, warehouse, analytics     |
| `key_features` | bloks    | Allows: feature_item, max 8                                              |
| `body`         | bloks    | Same sections as page                                                    |
| SEO fields     |          |                                                                          |

### case_study

| Field         | Type                                        | Rules                                           |
| ------------- | ------------------------------------------- | ----------------------------------------------- |
| `title`       | text                                        | required, translatable, max 90                  |
| `client_name` | text                                        | required, **not** translatable (a name), max 60 |
| `client_logo` | asset                                       | images                                          |
| `country`     | option                                      | required: de, fr, uk                            |
| `summary`     | textarea                                    | required, translatable, max 300                 |
| `cover_image` | asset                                       | required, images                                |
| `products`    | references (multi-options, source: stories) | only `product` stories, max 4                   |
| `body`        | bloks                                       | Same sections as page                           |
| SEO fields    |                                             |                                                 |

### article

| Field              | Type       | Rules                           |
| ------------------ | ---------- | ------------------------------- |
| `title`            | text       | required, translatable, max 90  |
| `excerpt`          | textarea   | required, translatable, max 240 |
| `cover_image`      | asset      | required, images                |
| `author_name`      | text       | required, max 60                |
| `published_date`   | datetime   | required                        |
| `content`          | richtext   | required, translatable          |
| `related_articles` | references | only `article` stories, max 3   |
| SEO fields         |            |                                 |

### global_settings

| Field               | Type     | Rules                                          |
| ------------------- | -------- | ---------------------------------------------- |
| `site_name`         | text     | required, max 40                               |
| `main_navigation`   | bloks    | Allows: nav_link, max 7                        |
| `footer_navigation` | bloks    | Allows: nav_link, max 12                       |
| `footer_text`       | textarea | translatable, max 300                          |
| `contact_email`     | text     | required, regex for an email shape             |
| `contact_phone`     | text     | max 30                                         |
| `default_og_image`  | asset    | images. Fallback when a page has no `og_image` |

## 3. Nestable blocks

| Block                  | Fields                                                                                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **hero**               | `headline` text req/transl/90, `subheadline` textarea transl/240, `image` asset req, `cta_label` text transl/30, `cta_link` multilink, `layout` option (image_right, image_background) |
| **feature_grid**       | `headline` text transl, `intro` textarea transl, `items` bloks (feature_item, 1-12, required), `columns` option (2, 3, 4)                                                              |
| **feature_item**       | `icon` asset, `title` text req/transl/60, `description` textarea transl/240, `link` multilink                                                                                          |
| **testimonial**        | `quote` textarea req/transl/400, `author_name` text req, `author_role` text transl, `company` text, `avatar` asset                                                                     |
| **cta**                | `headline` text req/transl, `text` textarea transl, `button_label` text req/transl/30, `button_link` multilink req, `variant` option (primary, subtle)                                 |
| **rich_text_section**  | `headline` text transl, `content` richtext req/transl                                                                                                                                  |
| **image_section**      | `image` asset req, `caption` text transl/160, `width` option (contained, full)                                                                                                         |
| **statistics_section** | `headline` text transl, `stats` bloks (statistic_item, 1-6, required)                                                                                                                  |
| **statistic_item**     | `value` text req/transl/12, `label` text req/transl/60                                                                                                                                 |
| **nav_link**           | `label` text req/transl/40, `link` multilink req                                                                                                                                       |

**Nesting rules:** sections can only live in a `body`; items can only live in their one parent; content types can never be nested (`is_nestable: false`). Every `bloks` field has an explicit allow list, and a unit test enforces that.

---

## 4. Modelling decisions

### Story or block?

A **story** is something with its own URL, its own publishing lifecycle, or that is reused by reference: pages, products, case studies, articles, the global settings. A **block** is a piece of a story that has no life of its own: a hero belongs to one page and is published with it.

Quick test: _"Would an editor ever want to publish, link to, or reuse this on its own?"_ Yes → story. No → block.

### When to make a reusable block

Make a block when the **same structure** appears in more than one place (sections in every `body`, `nav_link` in two navigation fields, `feature_item` in both `feature_grid` and `product.key_features`). Do not make a block for a one-off group of fields: use plain fields on the parent instead. The hero CTA is two fields (`cta_label`, `cta_link`) rather than a nested `button` block, because there is exactly one and nesting would cost editors an extra click for nothing.

Repeating structured items (stats, features, links) **must** be blocks, because Storyblok has no repeater field: a `bloks` field restricted to one item block is the idiom.

### Global content

One `global_settings` story at `global/settings`, fetched once per request by the website layout (and cached). Editors change navigation and footer in one place. The website never routes `global/*`, and the story has no SEO fields because it is not a page.

Alternatives: datasources (good for simple key/value lists such as country codes, poor for structured or translated navigation); a "global" nestable block referenced into each page (adds a reference resolve on every request for no gain).

### SEO metadata

Plain fields in an "SEO" tab, shared through one `seoFields` definition so all content types stay identical. Chosen over the SEO app field because it works on every plan, every value is individually translatable, and the quality engine can audit it without depending on a plugin's data shape. Fallbacks are handled in code, not by duplicating content: `seo_title` → `name`/`title`, `seo_description` → `summary`/`excerpt`, `og_image` → `global_settings.default_og_image`.

### Avoiding an overly complex model

- One flat list of 7 sections, shared by all body fields, instead of per-type variants.
- No layout blocks (`row`, `column`, `grid`): layout is the website's job, editors pick content.
- No styling fields beyond a few semantic options (`variant`, `width`, `columns`). Editors choose intent, not colours or pixels.
- Item blocks are hidden from the section menu by the allow lists, so editors only see what fits where they are.
- Two levels of nesting at most (story → section → item).

### References vs nesting

`case_study.products` and `article.related_articles` are references: the product is its own story, and its name or image change once and show up everywhere. Nesting a copy would drift. The website fetches with `resolve_relations: ['case_study.products', 'article.related_articles']`.

### Required fields and alt text

`required` makes the editor reject an empty value while someone is editing that story. It gives no space-wide view ("which German values are missing?"), and alt text lives on the asset (`asset.alt`), which a schema cannot make required. Both gaps are exactly what the quality engine (M4) reports. How `required` behaves for non-default languages is to be checked on your space in M1.

Checked on the space (2026-12-12): `required` is enforced per language **at publish time only**. Publishing with an empty German `name` fails with "Name in Product is required in de language", but the editor offers **Publish anyway**, and saving a draft is never blocked. In a non-default language, each translatable field also has a **translate toggle**: when it is off, the field shows and delivers the default-language value.

---

## 5. Translated content

The space uses **field-level translation**: `en` is the default language, `de` is added in **Settings → Internationalization**. Each field with **Translatable** on gets a value per language inside the same story. In the Management API the German value arrives as `headline__i18n__de` next to `headline`. The Content Delivery API returns the resolved value when called with `language: 'de'`, and `fallback_lang` can fill gaps.

`bloks` fields cannot be translatable (Storyblok supports translation on every field type except Blocks). So the **structure** (which sections, in what order) is shared across languages, and only the values inside are translated. That is exactly right for a marketing site where German and English pages should have the same sections.

| Strategy                                        | Use when                                                             | RoutePilot                                       |
| ----------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------ |
| **Field-level**                                 | Same structure in every language, one team                           | ✅ Chosen. Marketing pages mirror each other     |
| **Folder-level** (`/de/...`, `/en/...` folders) | Structure differs per market (e.g. a UK-only campaign page)          | Possible later for market-specific landing pages |
| **Space-level** (one space per region)          | Separate regional teams, workflows, permissions; synced via CLI/MAPI | Overkill for one marketing team                  |

**Translated slugs** (`/de/produkte/...`) are not built into field-level translation. They need the _Translatable Slugs_ app. That decision belongs to M3 (i18n), and the M3 plan will check whether the app is available on the free plan.

---

## 6. Creating the model with the CLI (recommended)

`storyblok schema push` reads `packages/content-model/src/schema.ts` and creates or updates the blocks and folders in your space. `schema validate` runs fully offline and is part of CI.

```bash
# 1. Validate locally (no login needed)
pnpm schema:validate

# 2. Log in once with a Personal Access Token
#    (Storyblok → My account → Personal access tokens). Choose the EU region.
pnpm --filter @routepilot/content-model exec storyblok login

# 3. Preview the changes against your space (find the space ID in Settings → General)
pnpm --filter @routepilot/content-model schema:push:dry <SPACE_ID>

# 4. Apply
pnpm --filter @routepilot/content-model schema:push <SPACE_ID>
```

> **Not yet run against a real space.** The schema passes `storyblok schema validate`, `@storyblok/schema`'s `validateSchema()` and the unit tests. The first real push happens on your space; if the CLI rejects anything, paste the output and we fix the definition.

A fresh space ships with demo blocks (`page`, `teaser`, `grid`, `feature`). `schema push` updates `page` to our definition and leaves the others alone. Delete the demo stories and blocks by hand, or use `--delete` only once you are sure nothing else in the space matters.

## 7. Creating the model by hand in the Storyblok UI

Doing this once by hand is worth it for interviews, even if you then use the CLI. Storyblok's UI labels change occasionally, so treat the click paths as approximate.

0. **Create the space** (skip if you already have one for this project):
1. In Storyblok open **My Spaces** → **+ Add Space**.
2. **Plan:** the free Starter plan is enough for M1–M4. New spaces get a 45-day Growth Plus trial according to the [pricing page](https://www.storyblok.com/pricing); nothing in this project depends on it.
3. **Name:** `RoutePilot Content Hub`. The name is only a label and can be changed later.
4. **Server location:** **Europe**. This is **permanent**: a space cannot move region later, and the region decides every API host (`api.storyblok.com`, `mapi.storyblok.com`) and the `region: 'eu'` setting in Nuxt. RoutePilot is a European company, and EU hosting matters for GDPR conversations.
5. If Storyblok offers demo content, either choice is fine. A new space usually includes demo blocks (`page`, `teaser`, `grid`, `feature`) and a `home` story; `schema push` replaces `page` and leaves the others, which you can delete later.
6. **Note the space ID:** **Settings → Space**, shown at the top of the page (it is also the number in the URL `app.storyblok.com/#/me/spaces/<SPACE_ID>/...`). The CLI push commands need it.
7. **Access tokens:** **Settings → Access Tokens** usually already has a **Preview** token (create one if not) (draft + published content). M2 needs it in `apps/web/.env`; never commit it. A **Public** token (published only) is created later for production.

After a manual setup, run `schema:push:dry` against the space: an empty diff proves the UI and the code agree.

## 8. Starter content for the website (M2)

The schema creates blocks, not stories. The website needs these stories (all in the default language first):

| Story             | Where             | Content type      | Minimum to fill in                                   |
| ----------------- | ----------------- | ----------------- | ---------------------------------------------------- |
| `home`            | root              | `page`            | One Hero (headline) in Body                          |
| `products/*`      | folder `products` | `product`         | Name, summary, image, category (the required fields) |
| `global/settings` | folder `global`   | `global_settings` | Site name, a few Navigation links in Main navigation |
| `contact`         | root (optional)   | `page`            | A Hero or a Rich text section                        |

Create folders with **Content → Create new → Folder** (name, slug, default content type). Move an existing story into a folder from its **⋯ menu → Move**. Publish every story; the production build only sees published content.

A story outside these folders still renders through the catch-all route (`/audi`), but the listing pages only show stories inside their folder.
