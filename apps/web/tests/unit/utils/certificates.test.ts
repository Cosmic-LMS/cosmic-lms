import { describe, it, expect } from 'bun:test'
import { isCertificateEligible, CertificateSettingsForEligibility } from '@/app/utils/certificates'
import { Course } from '@/app/types'

function makeCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: 1,
    title: 'Test Course',
    slug: 'test',
    description: '',
    logoUrl: null,
    progress: 0,
    isEnrolled: false,
    isActive: true,
    position: 0,
    professionId: null,
    ...overrides,
  } as Course
}

const enabledSettings: CertificateSettingsForEligibility = {
  enabled: true,
  minProgressPercent: 80,
  allowStudentGeneration: true,
}

describe('isCertificateEligible', () => {
  it('returns false when settings are null', () => {
    const course = makeCourse({ isEnrolled: true, progress: 100 })
    expect(isCertificateEligible(course, null)).toBe(false)
  })

  it('returns false when settings are undefined', () => {
    const course = makeCourse({ isEnrolled: true, progress: 100 })
    expect(isCertificateEligible(course, undefined)).toBe(false)
  })

  it('returns false when certificates are disabled', () => {
    const course = makeCourse({ isEnrolled: true, progress: 100 })
    expect(isCertificateEligible(course, { ...enabledSettings, enabled: false })).toBe(false)
  })

  it('returns false when student generation is not allowed', () => {
    const course = makeCourse({ isEnrolled: true, progress: 100 })
    expect(isCertificateEligible(course, { ...enabledSettings, allowStudentGeneration: false })).toBe(false)
  })

  it('returns false when student is not enrolled', () => {
    const course = makeCourse({ isEnrolled: false, progress: 100 })
    expect(isCertificateEligible(course, enabledSettings)).toBe(false)
  })

  it('returns false when progress is below threshold', () => {
    const course = makeCourse({ isEnrolled: true, progress: 79 })
    expect(isCertificateEligible(course, enabledSettings)).toBe(false)
  })

  it('returns true when progress equals threshold', () => {
    const course = makeCourse({ isEnrolled: true, progress: 80 })
    expect(isCertificateEligible(course, enabledSettings)).toBe(true)
  })

  it('returns true when progress exceeds threshold', () => {
    const course = makeCourse({ isEnrolled: true, progress: 100 })
    expect(isCertificateEligible(course, enabledSettings)).toBe(true)
  })

  it('treats missing progress as 0', () => {
    const course = makeCourse({ isEnrolled: true, progress: undefined as any })
    expect(isCertificateEligible(course, enabledSettings)).toBe(false)
  })

  it('works with 0% threshold (any enrolled student gets certificate)', () => {
    const course = makeCourse({ isEnrolled: true, progress: 0 })
    expect(isCertificateEligible(course, { ...enabledSettings, minProgressPercent: 0 })).toBe(true)
  })
})
