import { describe, it, expect } from 'bun:test'
import { hashPassword, verifyPassword, generateToken, verifyToken } from '../../src/lib/auth'
import { TEST_PASSWORD, TEST_EMAIL, TEST_USER_ID, TEST_ROLES, TEST_ROLES_MULTIPLE } from './helpers/test-data'

describe('Auth utilities', () => {
  describe('hashPassword', () => {
    it('should hash a password', async () => {
      const hash = await hashPassword(TEST_PASSWORD)

      expect(hash).toBeString()
      expect(hash).not.toBe(TEST_PASSWORD)
      expect(hash.length).toBeGreaterThan(0)
    })

    it('should produce different hashes for the same password', async () => {
      const hash1 = await hashPassword(TEST_PASSWORD)
      const hash2 = await hashPassword(TEST_PASSWORD)

      expect(hash1).not.toBe(hash2)
    })
  })

  describe('verifyPassword', () => {
    it('should verify correct password', async () => {
      const hash = await hashPassword(TEST_PASSWORD)

      const isValid = await verifyPassword(TEST_PASSWORD, hash)
      expect(isValid).toBe(true)
    })

    it('should reject incorrect password', async () => {
      const wrongPassword = 'wrongPassword'
      const hash = await hashPassword(TEST_PASSWORD)

      const isValid = await verifyPassword(wrongPassword, hash)
      expect(isValid).toBe(false)
    })
  })

  describe('generateToken', () => {
    it('should generate a valid JWT token', () => {
      const token = generateToken(TEST_USER_ID, TEST_EMAIL, TEST_ROLES, 'test-tenant-id', 'test-school', 'staff')

      expect(token).toBeString()
      expect(token.split('.')).toHaveLength(3) // JWT has 3 parts
    })

    it('should include user data in token', () => {
      const token = generateToken(TEST_USER_ID, TEST_EMAIL, TEST_ROLES_MULTIPLE, 'test-tenant-id', 'test-school', 'staff')
      const decoded = verifyToken(token)

      expect(decoded).not.toBeNull()
      expect(decoded?.userId).toBe(TEST_USER_ID)
      expect(decoded?.email).toBe(TEST_EMAIL)
      expect(decoded?.roles).toEqual(TEST_ROLES_MULTIPLE)
      expect(decoded?.tenantSlug).toBe('test-school')
      expect(decoded?.userType).toBe('staff')
    })
  })

  describe('verifyToken', () => {
    it('should verify valid token', () => {
      const token = generateToken(TEST_USER_ID, TEST_EMAIL, TEST_ROLES, 'test-tenant-id', 'test-school', 'student')
      const decoded = verifyToken(token)

      expect(decoded).not.toBeNull()
      expect(decoded?.userId).toBe(TEST_USER_ID)
      expect(decoded?.email).toBe(TEST_EMAIL)
    })

    it('should reject invalid token', () => {
      const invalidToken = 'invalid.token.here'
      const decoded = verifyToken(invalidToken)

      expect(decoded).toBeNull()
    })

    it('should reject empty token', () => {
      const decoded = verifyToken('')
      expect(decoded).toBeNull()
    })
  })
})









