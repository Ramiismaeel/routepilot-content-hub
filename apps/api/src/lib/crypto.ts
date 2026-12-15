import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto'

/**
 * A URL-safe random string from the OS CSPRNG. 32 bytes = 256 bits of entropy,
 * encoded as 43 base64url characters. Used for state, PKCE verifier and ids.
 */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url')
}

/**
 * PKCE (RFC 7636). The verifier stays on the server; only its SHA-256 hash, the
 * challenge, is sent to the authorization server in the browser redirect.
 * 32 random bytes give a 43-character verifier, the minimum length the RFC allows.
 */
export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomToken(32)
  return { verifier, challenge: pkceChallenge(verifier) }
}

/** code_challenge = BASE64URL(SHA256(ASCII(code_verifier))), method S256. */
export function pkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier, 'ascii').digest('base64url')
}

/**
 * Constant-time string comparison. A normal `===` returns as soon as one
 * character differs, which in theory lets an attacker learn a secret one
 * character at a time from response timing. Hashing first makes both inputs
 * the same length, which timingSafeEqual requires.
 */
export function safeEqual(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a).digest()
  const hashB = createHash('sha256').update(b).digest()
  return timingSafeEqual(hashA, hashB)
}

/** Short, non-reversible fingerprint of a secret, for logs and rate-limit keys. */
export function fingerprint(secret: string): string {
  return createHash('sha256').update(secret).digest('base64url').slice(0, 16)
}

const IV_BYTES = 12
const TAG_BYTES = 16

/**
 * AES-256-GCM encryption for records at rest (sessions, OAuth transactions).
 * GCM is authenticated: a modified ciphertext fails to decrypt instead of
 * producing garbage. Output: base64url(iv | tag | ciphertext).
 *
 * `context` is bound as additional authenticated data (AAD), so a record
 * encrypted for key "session:A" cannot be copied to "session:B" and still
 * decrypt: a store-level swap attack fails.
 */
export class Cipher {
  readonly #key: Buffer

  constructor(key: Buffer) {
    if (key.length !== 32) throw new Error('Cipher key must be 32 bytes')
    this.#key = key
  }

  encrypt(plaintext: string, context: string): string {
    const iv = randomBytes(IV_BYTES)
    const cipher = createCipheriv('aes-256-gcm', this.#key, iv)
    cipher.setAAD(Buffer.from(context))
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
    return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url')
  }

  /** Returns null when the payload was tampered with, or encrypted with another key or context. */
  decrypt(payload: string, context: string): string | null {
    try {
      const data = Buffer.from(payload, 'base64url')
      const iv = data.subarray(0, IV_BYTES)
      const tag = data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES)
      const ciphertext = data.subarray(IV_BYTES + TAG_BYTES)
      const decipher = createDecipheriv('aes-256-gcm', this.#key, iv)
      decipher.setAAD(Buffer.from(context))
      decipher.setAuthTag(tag)
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
    } catch {
      return null
    }
  }
}
