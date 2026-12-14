import { describe, expect, it } from 'vitest'
import { redactUrl } from '../src/lib/redact-url.js'

describe('redactUrl', () => {
  it.each([
    ['/api/health', '/api/health'],
    ['/api/stories?page=2&search=truck', '/api/stories?page=2&search=truck'],
    [
      '/api/auth/callback?code=abc&state=xyz&space_id=1',
      '/api/auth/callback?code=[REDACTED]&state=[REDACTED]&space_id=1',
    ],
    ['/x?CODE=abc', '/x?CODE=[REDACTED]'],
    ['/x?refresh%5Ftoken=abc', '/x?refresh%5Ftoken=[REDACTED]'],
    ['/x?code', '/x?code=[REDACTED]'],
    ['/x?%E0%A4%A=1', '/x?%E0%A4%A=1'],
  ])('%s -> %s', (input, expected) => {
    expect(redactUrl(input)).toBe(expected)
  })
})
