import { describe, expect, it } from 'vitest'
import { Cipher, createPkcePair, pkceChallenge, randomToken, safeEqual } from '../src/lib/crypto.js'

describe('PKCE', () => {
  it('matches the S256 example from RFC 7636, Appendix B', () => {
    expect(pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    )
  })

  it('creates a verifier within the RFC length and alphabet (43-128 unreserved chars)', () => {
    const { verifier, challenge } = createPkcePair()
    expect(verifier).toMatch(/^[A-Za-z0-9\-._~]{43,128}$/)
    expect(challenge).toBe(pkceChallenge(verifier))
    expect(challenge).not.toContain('=') // base64url without padding
  })
})

describe('randomToken', () => {
  it('returns 256-bit URL-safe values that do not repeat', () => {
    const tokens = new Set(Array.from({ length: 1000 }, () => randomToken()))
    expect(tokens.size).toBe(1000)
    for (const token of tokens) expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })
})

describe('safeEqual', () => {
  it('compares values of any length', () => {
    expect(safeEqual('abc', 'abc')).toBe(true)
    expect(safeEqual('abc', 'abd')).toBe(false)
    expect(safeEqual('abc', 'abcd')).toBe(false)
    expect(safeEqual('', 'a')).toBe(false)
  })
})

describe('Cipher (AES-256-GCM)', () => {
  const cipher = new Cipher(Buffer.alloc(32, 1))

  it('round-trips and never contains the plaintext', () => {
    const sealed = cipher.encrypt('{"accessToken":"secret"}', 'session:a')
    expect(sealed).not.toContain('secret')
    expect(cipher.decrypt(sealed, 'session:a')).toBe('{"accessToken":"secret"}')
  })

  it('uses a fresh IV, so equal plaintexts encrypt differently', () => {
    expect(cipher.encrypt('same', 'k')).not.toBe(cipher.encrypt('same', 'k'))
  })

  it('rejects a tampered payload', () => {
    const sealed = Buffer.from(cipher.encrypt('hello', 'k'), 'base64url')
    sealed.writeUInt8(sealed.readUInt8(sealed.length - 1) ^ 1, sealed.length - 1)
    expect(cipher.decrypt(sealed.toString('base64url'), 'k')).toBeNull()
  })

  it('rejects a record moved to another key (bound context)', () => {
    expect(cipher.decrypt(cipher.encrypt('hello', 'session:a'), 'session:b')).toBeNull()
  })

  it('rejects another key and garbage', () => {
    const other = new Cipher(Buffer.alloc(32, 2))
    expect(other.decrypt(cipher.encrypt('hello', 'k'), 'k')).toBeNull()
    expect(cipher.decrypt('not-a-payload', 'k')).toBeNull()
  })
})
