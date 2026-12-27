import { describe, it, expect } from 'bun:test'
import { sanitizeReturnUrl, withReturnUrl } from '@/app/lib/return-url'

describe('sanitizeReturnUrl', () => {
  it('accepts a relative path with its query string', () => {
    expect(sanitizeReturnUrl('/lesson/42')).toBe('/lesson/42')
    expect(sanitizeReturnUrl('/review/7?tab=criteria')).toBe('/review/7?tab=criteria')
  })

  it('decodes percent-encoded values', () => {
    expect(sanitizeReturnUrl('%2Fhomework%2F3')).toBe('/homework/3')
  })

  it('rejects empty and missing values', () => {
    expect(sanitizeReturnUrl(null)).toBeNull()
    expect(sanitizeReturnUrl(undefined)).toBeNull()
    expect(sanitizeReturnUrl('')).toBeNull()
  })

  it('rejects off-origin targets (open-redirect guard)', () => {
    expect(sanitizeReturnUrl('https://evil.com')).toBeNull()
    expect(sanitizeReturnUrl('//evil.com')).toBeNull()
    expect(sanitizeReturnUrl('%2F%2Fevil.com')).toBeNull()
    expect(sanitizeReturnUrl('/\\evil.com')).toBeNull()
    expect(sanitizeReturnUrl('lesson/42')).toBeNull()
  })

  it('rejects auth pages so login cannot loop back into itself', () => {
    expect(sanitizeReturnUrl('/login')).toBeNull()
    expect(sanitizeReturnUrl('/login?auth_error=1')).toBeNull()
    expect(sanitizeReturnUrl('/register/student')).toBeNull()
    expect(sanitizeReturnUrl('/reset-password')).toBeNull()
    expect(sanitizeReturnUrl('/')).toBeNull()
  })

  it('does not reject paths that merely start with an auth path name', () => {
    expect(sanitizeReturnUrl('/logins-report')).toBe('/logins-report')
  })
})

describe('withReturnUrl', () => {
  it('appends an encoded returnUrl param', () => {
    expect(withReturnUrl('/login', '/lesson/42')).toBe('/login?returnUrl=%2Flesson%2F42')
  })

  it('uses & when the login url already has a query string', () => {
    expect(withReturnUrl('/login?auth_error=1', '/lesson/42')).toBe(
      '/login?auth_error=1&returnUrl=%2Flesson%2F42'
    )
  })

  it('leaves the url untouched when the target is not usable', () => {
    expect(withReturnUrl('/login', 'https://evil.com')).toBe('/login')
    expect(withReturnUrl('/login', null)).toBe('/login')
  })
})
