import { describe, it, expect } from 'bun:test'
import { encrypt, decrypt, generateEncryptionKey } from '../../../src/lib/encryption'

describe('Encryption utilities', () => {
  // Valid 32-byte key in hex format
  const TEST_KEY_HEX = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'

  describe('encrypt()', () => {
    it('should encrypt a string', () => {
      const plaintext = 'my-smtp-password'
      const encrypted = encrypt(plaintext, TEST_KEY_HEX)

      expect(encrypted).toBeString()
      expect(encrypted).not.toBe(plaintext)
    })

    it('should return encrypted data in iv:authTag:data format', () => {
      const encrypted = encrypt('test', TEST_KEY_HEX)
      const parts = encrypted.split(':')

      expect(parts).toHaveLength(3)
      // IV should be 32 hex chars (16 bytes)
      expect(parts[0]).toHaveLength(32)
      // Auth tag should be 32 hex chars (16 bytes)
      expect(parts[1]).toHaveLength(32)
      // Encrypted data should be non-empty
      expect(parts[2]!.length).toBeGreaterThan(0)
    })

    it('should produce different ciphertexts for same plaintext (random IV)', () => {
      const plaintext = 'same-password'
      const encrypted1 = encrypt(plaintext, TEST_KEY_HEX)
      const encrypted2 = encrypt(plaintext, TEST_KEY_HEX)

      expect(encrypted1).not.toBe(encrypted2)
    })

    it('should throw error for invalid key length', () => {
      const shortKey = '0123456789abcdef' // Only 8 bytes

      expect(() => encrypt('test', shortKey)).toThrow('Encryption key must be 32 bytes')
    })

    it('should accept base64 encoded keys', () => {
      const key = generateEncryptionKey('base64')
      const encrypted = encrypt('test', key)

      expect(encrypted).toBeString()
    })
  })

  describe('decrypt()', () => {
    it('should decrypt to original plaintext', () => {
      const plaintext = 'my-secret-password'
      const encrypted = encrypt(plaintext, TEST_KEY_HEX)
      const decrypted = decrypt(encrypted, TEST_KEY_HEX)

      expect(decrypted).toBe(plaintext)
    })

    it('should decrypt unicode strings', () => {
      const plaintext = 'пароль-123-password'
      const encrypted = encrypt(plaintext, TEST_KEY_HEX)
      const decrypted = decrypt(encrypted, TEST_KEY_HEX)

      expect(decrypted).toBe(plaintext)
    })

    it('should throw error for invalid format', () => {
      expect(() => decrypt('invalid-data', TEST_KEY_HEX)).toThrow('Invalid encrypted data format')
    })

    it('should throw error for tampered data', () => {
      const encrypted = encrypt('test', TEST_KEY_HEX)
      const parts = encrypted.split(':')
      // Tamper with the encrypted data
      parts[2] = parts[2]!.slice(0, -2) + 'ff'
      const tampered = parts.join(':')

      expect(() => decrypt(tampered, TEST_KEY_HEX)).toThrow()
    })

    it('should throw error for wrong key', () => {
      const encrypted = encrypt('test', TEST_KEY_HEX)
      const wrongKey = 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210'

      expect(() => decrypt(encrypted, wrongKey)).toThrow()
    })
  })

  describe('generateEncryptionKey()', () => {
    it('should generate valid hex key by default', () => {
      const key = generateEncryptionKey()

      expect(key).toHaveLength(64) // 32 bytes in hex
      expect(/^[0-9a-f]+$/i.test(key)).toBe(true)
    })

    it('should generate valid base64 key', () => {
      const key = generateEncryptionKey('base64')

      expect(key).toHaveLength(44) // 32 bytes in base64
    })

    it('should generate unique keys', () => {
      const key1 = generateEncryptionKey()
      const key2 = generateEncryptionKey()

      expect(key1).not.toBe(key2)
    })

    it('should generate keys usable for encryption', () => {
      const key = generateEncryptionKey()
      const encrypted = encrypt('test', key)
      const decrypted = decrypt(encrypted, key)

      expect(decrypted).toBe('test')
    })
  })
})
