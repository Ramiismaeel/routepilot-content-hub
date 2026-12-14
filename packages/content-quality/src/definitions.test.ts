import { describe, expect, it } from 'vitest'
import { blockDefinitionsFromSchema, routePilotDefinitions } from './definitions.js'

describe('block definitions', () => {
  it('reads the Management API component shape (schema keyed by field name)', () => {
    const defs = blockDefinitionsFromSchema([
      {
        name: 'hero',
        is_root: false,
        schema: {
          headline: { type: 'text', required: true, translatable: true },
          tab: { type: 'tab' },
        },
      },
    ])
    expect(defs.get('hero')).toEqual({
      name: 'hero',
      isContentType: false,
      fields: [
        { name: 'headline', type: 'text', required: true, translatable: true },
        { name: 'tab', type: 'tab' },
      ],
    })
  })

  it('derives RoutePilot definitions from the content model in code', () => {
    expect(routePilotDefinitions.get('case_study')?.isContentType).toBe(true)
    expect(routePilotDefinitions.get('hero')?.fields.find((f) => f.name === 'headline')).toEqual({
      name: 'headline',
      type: 'text',
      required: true,
      translatable: true,
    })
  })
})
