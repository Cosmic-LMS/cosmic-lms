import { Course } from '@/app/types'

export interface CertificateSettingsForEligibility {
  enabled: boolean
  minProgressPercent: number
  allowStudentGeneration: boolean
}

/**
 * Check if a course is eligible for certificate generation
 * Used in Dashboard, Library, and CoursesByProfession components
 */
export function isCertificateEligible(
  course: Course,
  settings: CertificateSettingsForEligibility | null | undefined
): boolean {
  if (!settings?.enabled || !settings?.allowStudentGeneration) return false
  if (!course.isEnrolled) return false
  const progress = course.progress || 0
  return progress >= settings.minProgressPercent
}
