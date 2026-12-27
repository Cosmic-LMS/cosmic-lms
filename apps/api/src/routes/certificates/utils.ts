import { prisma } from '../../lib/prisma'
import { parseTenantMetadata } from '../../lib/metadata'
import crypto from 'crypto'

/**
 * Generate a slug identifier from school name.
 * Takes first letters of words (up to 4) or first 4 chars if single word.
 * Example: "Acme Academy" -> "AA", "MySchool" -> "MYSC"
 */
function generateSlugFromSchoolName(schoolName: string): string {
  const words = schoolName.trim().split(/\s+/).filter(w => w.length > 0)
  if (words.length > 1) {
    // Multiple words: take first letter of each (up to 4 words)
    return words.slice(0, 4).map(w => w.charAt(0).toUpperCase()).join('')
  }
  // Single word: take first 4 characters
  return schoolName.slice(0, 4).toUpperCase()
}

/**
 * Check if slug is a system default (not customized by user)
 */
function isSystemDefaultSlug(slug: string): boolean {
  return slug === 'default' || slug === 'cosmic'
}

/**
 * Generate unique certificate code: CL-{identifier}-{YYMMDD}-{hash8}
 * For self-hosted with system default slug, uses school name abbreviation instead.
 */
export function generateCertificateCode(tenantSlug: string, schoolName?: string): string {
  const date = new Date()
  const yy = date.getFullYear().toString().slice(-2)
  const mm = (date.getMonth() + 1).toString().padStart(2, '0')
  const dd = date.getDate().toString().padStart(2, '0')
  const hash = crypto.randomBytes(4).toString('hex') // 8 hex chars (~4 billion combinations)

  // For self-hosted instances with system default slug, use school name abbreviation
  const identifier = isSystemDefaultSlug(tenantSlug) && schoolName
    ? generateSlugFromSchoolName(schoolName)
    : tenantSlug

  return `CL-${identifier}-${yy}${mm}${dd}-${hash}`
}

/**
 * Validate URL format (must be https:// for external URLs)
 */
export function isValidUrl(url: string): boolean {
  try {
    const urlObj = new URL(url)
    return ['http:', 'https:'].includes(urlObj.protocol)
  } catch {
    return false
  }
}

/**
 * Create certificate with race condition handling.
 * Uses upsert-like pattern: try create, if duplicate exists, return existing.
 */
export async function createCertificateSafe(data: {
  studentId: string
  courseId: number
  tenantId: string
  tenantSlug: string
  schoolName: string
  progressPercent: number
  studentName: string
  courseName: string
  locale: string
  metadata?: { issuedBy: string; issuedByEmail: string | null; bypassedProgress: boolean }
}): Promise<{ certificate: Awaited<ReturnType<typeof prisma.certificate.create>>; alreadyExisted: boolean }> {
  const code = generateCertificateCode(data.tenantSlug, data.schoolName)

  try {
    const certificate = await prisma.certificate.create({
      data: {
        studentId: data.studentId,
        courseId: data.courseId,
        tenantId: data.tenantId,
        code,
        progressPercent: data.progressPercent,
        studentName: data.studentName,
        courseName: data.courseName,
        locale: data.locale,
        metadata: data.metadata
      }
    })
    return { certificate, alreadyExisted: false }
  } catch (error: unknown) {
    // Handle unique constraint violation (race condition - certificate was created by another request)
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      const existing = await prisma.certificate.findUnique({
        where: {
          studentId_courseId: {
            studentId: data.studentId,
            courseId: data.courseId
          }
        }
      })
      if (existing) {
        return { certificate: existing, alreadyExisted: true }
      }
    }
    throw error
  }
}

/**
 * Calculate course progress for a student
 */
export async function calculateCourseProgress(studentId: string, courseId: number): Promise<number> {
  // Get all active lessons in the course
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: {
      sections: {
        where: { isActive: true },
        select: {
          lessons: {
            where: { isActive: true },
            select: { id: true }
          }
        }
      }
    }
  })

  if (!course) return 0

  const lessonIds = course.sections.flatMap(s => s.lessons.map(l => l.id))
  const totalLessons = lessonIds.length

  if (totalLessons === 0) return 0

  // Count completed lessons
  const completedCount = await prisma.userProgress.count({
    where: {
      studentId,
      lessonId: { in: lessonIds },
      status: 'completed'
    }
  })

  return Math.round((completedCount / totalLessons) * 100)
}

/**
 * Get certificate settings with defaults
 */
export function getCertificateSettings(metadata: ReturnType<typeof parseTenantMetadata>) {
  return {
    enabled: metadata.certificates?.enabled ?? true,
    minProgressPercent: metadata.certificates?.minProgressPercent ?? 80,
    allowStudentGeneration: metadata.certificates?.allowStudentGeneration ?? true,
    signatureType: metadata.certificates?.signatureType ?? 'text',
    signatureText: metadata.certificates?.signatureText,
    signatureImageUrl: metadata.certificates?.signatureImageUrl,
    customLogoUrl: metadata.certificates?.customLogoUrl,
    illustrationUrl: metadata.certificates?.illustrationUrl
  }
}
