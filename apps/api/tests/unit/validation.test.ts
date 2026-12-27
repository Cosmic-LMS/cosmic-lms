import { describe, it, expect } from 'bun:test'
import { validateEmail, validatePassword, sanitizeString } from '../../src/lib/validation'
import { UpdateBrandingSchema, UpdateProfileSchema } from '../../src/lib/validation/schemas'
import { TEST_EMAIL } from './helpers/test-data'

describe('Validation utilities', () => {
  describe('validateEmail', () => {
    it('should validate correct email addresses', () => {
      const validEmails = [
        TEST_EMAIL,
        'user.name@domain.co.uk',
        'user+tag@example.org',
        'user123@test-domain.com'
      ]

      validEmails.forEach(email => {
        expect(validateEmail(email)).toBe(true)
      })
    })

    it('should reject invalid email addresses', () => {
      const invalidEmails = [
        'notanemail',
        '@example.com',
        'user@',
        'user@domain',
        'user name@example.com',
        'user@domain..com'
      ]

      invalidEmails.forEach(email => {
        expect(validateEmail(email)).toBe(false)
      })
    })
  })

  describe('validatePassword', () => {
    it('should accept valid passwords', () => {
      const validPasswords = [
        'password123',
        'MySecure123',
        'a'.repeat(8),
        'a'.repeat(128)
      ]

      validPasswords.forEach(password => {
        const result = validatePassword(password)
        expect(result.valid).toBe(true)
        expect(result.error).toBeUndefined()
      })
    })

    it('should reject passwords shorter than 8 characters', () => {
      const shortPasswords = ['short', '1234567', '']

      shortPasswords.forEach(password => {
        const result = validatePassword(password)
        expect(result.valid).toBe(false)
        expect(result.error).toContain('at least 8 characters')
      })
    })

    it('should reject passwords longer than 128 characters', () => {
      const longPassword = 'a'.repeat(129)
      const result = validatePassword(longPassword)

      expect(result.valid).toBe(false)
      expect(result.error).toContain('less than 128 characters')
    })
  })

  describe('sanitizeString', () => {
    it('should trim whitespace', () => {
      const input = '  test string  '
      const result = sanitizeString(input, 100)

      expect(result).toBe('test string')
    })

    it('should truncate to max length', () => {
      const input = 'a'.repeat(200)
      const maxLength = 50
      const result = sanitizeString(input, maxLength)

      expect(result.length).toBe(maxLength)
    })

    it('should handle empty string', () => {
      const result = sanitizeString('', 100)
      expect(result).toBe('')
    })

    it('should handle string shorter than max length', () => {
      const input = 'short string'
      const result = sanitizeString(input, 100)

      expect(result).toBe('short string')
    })
  })
})

describe('UpdateBrandingSchema', () => {
  describe('valid inputs', () => {
    it('should accept valid schoolName', () => {
      const result = UpdateBrandingSchema.safeParse({ schoolName: 'My School' })
      expect(result.success).toBe(true)
    })

    it('should accept valid schoolTagline', () => {
      const result = UpdateBrandingSchema.safeParse({ schoolTagline: 'Education Excellence' })
      expect(result.success).toBe(true)
    })

    it('should accept valid schoolIcon URL', () => {
      const result = UpdateBrandingSchema.safeParse({ schoolIcon: 'https://example.com/icon.png' })
      expect(result.success).toBe(true)
    })

    it('should accept null schoolIcon', () => {
      const result = UpdateBrandingSchema.safeParse({ schoolIcon: null })
      expect(result.success).toBe(true)
    })

    it('should accept empty object (no updates)', () => {
      const result = UpdateBrandingSchema.safeParse({})
      expect(result.success).toBe(true)
    })

    it('should accept all fields together', () => {
      const result = UpdateBrandingSchema.safeParse({
        schoolName: 'My School',
        schoolTagline: 'Best Education',
        schoolIcon: 'https://example.com/logo.png'
      })
      expect(result.success).toBe(true)
    })

    it('should accept URLs with query parameters', () => {
      const result = UpdateBrandingSchema.safeParse({
        schoolIcon: 'https://example.com/icon.png?v=123&size=large'
      })
      expect(result.success).toBe(true)
    })
  })

  describe('invalid inputs', () => {
    it('should reject schoolName exceeding 100 characters', () => {
      const result = UpdateBrandingSchema.safeParse({ schoolName: 'a'.repeat(101) })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toContain('100')
      }
    })

    it('should reject schoolTagline exceeding 255 characters', () => {
      const result = UpdateBrandingSchema.safeParse({ schoolTagline: 'a'.repeat(256) })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toContain('255')
      }
    })

    it('should reject schoolIcon exceeding 500 characters', () => {
      const longUrl = 'https://example.com/' + 'a'.repeat(490) + '.png'
      const result = UpdateBrandingSchema.safeParse({ schoolIcon: longUrl })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toContain('500')
      }
    })

    it('should reject invalid URL for schoolIcon', () => {
      const result = UpdateBrandingSchema.safeParse({ schoolIcon: 'not-a-url' })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.error.issues[0]?.message).toContain('URL')
      }
    })

    it('should reject non-URL string for schoolIcon', () => {
      const result = UpdateBrandingSchema.safeParse({ schoolIcon: 'just some text' })
      expect(result.success).toBe(false)
    })

    it('should reject malformed URLs for schoolIcon', () => {
      const invalidUrls = [
        '://missing-protocol.com',
        'www.no-protocol.com',
        '/relative/path.png',
        'file.png'
      ]

      invalidUrls.forEach(url => {
        const result = UpdateBrandingSchema.safeParse({ schoolIcon: url })
        expect(result.success).toBe(false)
      })
    })
  })
})










describe('UpdateProfileSchema', () => {
  it('accepts null names, which the settings form sends for an emptied field', () => {
    const result = UpdateProfileSchema.safeParse({ firstName: 'Name', lastName: null, avatarUrl: null })
    expect(result.success).toBe(true)
  })

  it('accepts a partial update', () => {
    expect(UpdateProfileSchema.safeParse({ timezone: 'Europe/Moscow' }).success).toBe(true)
  })

  it('rejects names over 100 characters', () => {
    expect(UpdateProfileSchema.safeParse({ firstName: 'a'.repeat(101) }).success).toBe(false)
  })
})
