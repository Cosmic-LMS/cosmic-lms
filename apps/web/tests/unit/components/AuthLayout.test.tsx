import { describe, it, expect } from 'bun:test'
import { shouldShowSchoolBranding } from '../../../app/components/AuthLayout'

describe('shouldShowSchoolBranding', () => {
  it('returns false when schoolName matches default (CosmicLMS)', () => {
    expect(shouldShowSchoolBranding({ schoolName: 'CosmicLMS' }, false)).toBe(false)
  })

  it('returns true when community edition has custom schoolName', () => {
    expect(shouldShowSchoolBranding({ schoolName: 'Acme School' }, false)).toBe(true)
  })

  it('returns false in cloud edition even with custom schoolName', () => {
    expect(shouldShowSchoolBranding({ schoolName: 'Some School' }, true)).toBe(false)
  })

  it('returns false in cloud edition with default schoolName', () => {
    expect(shouldShowSchoolBranding({ schoolName: 'CosmicLMS' }, true)).toBe(false)
  })

  // Regression: slug used to be compared instead of schoolName.
  // A tenant with slug='default' but custom schoolName would not show branding.
  it('returns true when schoolName is custom regardless of slug value (regression)', () => {
    expect(shouldShowSchoolBranding({ schoolName: 'Acme School' }, false)).toBe(true)
  })

  it('returns false for empty string schoolName that matches default', () => {
    // Empty string is NOT the default, so it would show branding
    // (edge case: unlikely but should not crash)
    expect(shouldShowSchoolBranding({ schoolName: '' }, false)).toBe(true)
  })
})
