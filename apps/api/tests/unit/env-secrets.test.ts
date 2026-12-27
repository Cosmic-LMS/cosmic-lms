import { describe, it, expect } from 'bun:test'
import { validateJwtSecret, validateEncryptionKey } from '../../src/config/env'
import { createPluginCrypto } from '../../src/lib/services'
import { StaffRegisterSchema } from '../../src/lib/validation'

// H6 regressions: self-hosted installs must not run with publicly known secrets
// and self-registration must not pick its own roles.

const STRONG_JWT = 'q8Vt3mZ1xP0rL7nC2bY5wK9sH4dF6gJ1aE3uR8oT0iM='
const HEX_KEY = 'a3f1c9e27b4d6058e1f2a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8'

describe('validateJwtSecret', () => {
  it('rejects the apps/api/.env.example value', () => {
    expect(() => validateJwtSecret('your-very-secure-jwt-secret-at-least-32-characters-long', 'production')).toThrow(/example/)
    expect(() => validateJwtSecret('your-very-secure-jwt-secret-at-least-32-characters-long', 'development')).toThrow(/example/)
  })

  it('rejects short and low-entropy secrets', () => {
    expect(() => validateJwtSecret('short', 'production')).toThrow(/32 characters/)
    expect(() => validateJwtSecret('a'.repeat(64), 'production')).toThrow(/entropy/)
  })

  it('rejects test secrets in production only', () => {
    expect(() => validateJwtSecret('test-secret-key-at-least-32-characters-long', 'production')).toThrow(/test value/)
    expect(validateJwtSecret('test-secret-key-at-least-32-characters-long', 'test')).toBe('test-secret-key-at-least-32-characters-long')
  })

  it('accepts a random secret', () => {
    expect(validateJwtSecret(STRONG_JWT, 'production')).toBe(STRONG_JWT)
  })
})

describe('validateEncryptionKey', () => {
  it('allows an unset key', () => {
    expect(validateEncryptionKey('', 'production')).toBe('')
  })

  it('accepts 64 hex chars and base64 of 32 bytes', () => {
    expect(validateEncryptionKey(HEX_KEY, 'production')).toBe(HEX_KEY)
    const b64 = Buffer.alloc(32, 7).toString('base64')
    expect(validateEncryptionKey(b64, 'production')).toBe(b64)
  })

  it('rejects malformed keys at startup instead of at first use', () => {
    expect(() => validateEncryptionKey('not-a-key', 'production')).toThrow(/32 bytes/)
    expect(() => validateEncryptionKey('abcd'.repeat(8), 'production')).toThrow(/32 bytes/)
  })

  it('rejects the .env.example key in production', () => {
    const example = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
    expect(() => validateEncryptionKey(example, 'production')).toThrow(/example/)
    expect(validateEncryptionKey(example, 'development')).toBe(example)
  })
})

describe('createPluginCrypto', () => {
  it('refuses to encrypt without a key instead of letting plugins store plaintext', () => {
    const crypto = createPluginCrypto('')
    expect(crypto).toBeDefined()
    expect(() => crypto.encrypt('sk_live_123')).toThrow(/ENCRYPTION_KEY/)
    expect(() => crypto.decrypt('whatever')).toThrow(/ENCRYPTION_KEY/)
  })

  it('round-trips with a key', () => {
    const crypto = createPluginCrypto(HEX_KEY)
    const enc = crypto.encrypt('sk_live_123')
    expect(enc).not.toContain('sk_live_123')
    expect(crypto.decrypt(enc)).toBe('sk_live_123')
  })
})

describe('StaffRegisterSchema', () => {
  it('drops roles supplied in the request body', () => {
    const parsed = StaffRegisterSchema.parse({
      email: 'a@example.com',
      password: 'Sup3r-Secret-Pass!',
      roles: ['admin'],
    } as any)
    expect((parsed as any).roles).toBeUndefined()
  })
})
