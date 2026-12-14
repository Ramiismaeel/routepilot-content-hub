# Content quality engine (M4)

`packages/content-quality` analyses Storyblok stories and reports issues. It is pure TypeScript: no HTTP, no tokens, no UI. The API (M7) fetches stories from the Management API and passes them in; the Space App (M8) displays the result.

```mermaid
flowchart LR
  MAPI[Management API] -->|stories JSON| API[apps/api]
  Model[packages/content-model] -->|block definitions| Engine
  API -->|StoryInput + AuditOptions| Engine[packages/content-quality]
  Engine -->|StoryAudit, AuditSummary| API
  API -->|JSON| App[Space App dashboard]
```

## Usage

```ts
import { auditStory, routePilotAuditOptions, summarize } from '@routepilot/content-quality'

const audits = stories.map((story) => auditStory(story, routePilotAuditOptions))
const summary = summarize(audits, routePilotAuditOptions.locales)
```

## Rules

| Rule                                             | Severity                        | When                                                                                              |
| ------------------------------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------- |
| `missing-required-field`                         | error                           | A required field is empty in the default language (whitespace counts as empty).                   |
| `missing-image`                                  | error                           | A required asset field has no file.                                                               |
| `missing-alt-text`                               | warning                         | An image has a file but no alt text.                                                              |
| `missing-seo-title` / `missing-meta-description` | warning                         | The content type's SEO field is empty in what a locale would show.                                |
| `missing-translation`                            | warning                         | A translatable field has a default value but no translation: the page shows English.              |
| `empty-translation`                              | error if required, else warning | The translation is switched on but left empty: the page shows nothing.                            |
| `empty-heading`                                  | error                           | A rich text heading has no text.                                                                  |
| `extra-h1`                                       | warning                         | A hero that is not the first block, a second hero, or any hero on product, case study or article. |

Story status: `incomplete` with any error, `needs-attention` with only warnings, otherwise `ok`.

## How translations are stored

Verified with a real Management API export (`src/__fixtures__/home.mapi.json`):

| Visual Editor (German)            | Stored content                       |
| --------------------------------- | ------------------------------------ |
| Translate toggle on, text entered | `"headline__i18n__de": "Home Seite"` |
| Translate toggle on, left empty   | `"subheadline__i18n__de": ""`        |
| Translate toggle off              | no `cta_label__i18n__de` key         |

The default language has no suffix. Nested blocks store translations on their own fields the same way.

## Limits

- Checks one story at a time. Broken references and duplicate slugs need other stories and belong in the API.
- Blocks whose component is not in the definitions are skipped.
- Asset fields are not translatable in this model, so alt text is checked once.
