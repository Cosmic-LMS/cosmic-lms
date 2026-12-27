import { nanoid } from 'nanoid'
import { Prisma } from '@prisma/client'
import { prisma } from './prisma'
import { parseTenantMetadata, parseUserMetadata, updateUserMetadata } from './metadata'
import { isCloudEditionActive } from './edition'
import { getEmailService } from './email'
import type { EmailLocale } from './email/i18n'

export type VerificationStatus = 'verified' | 'pending' | 'legacy'

/**
 * Check if email verification is required for a tenant
 * - Cloud Edition: always required (has SES)
 * - Community Edition: only if SMTP is configured
 */
export async function isEmailVerificationRequired(tenantId: string): Promise<boolean> {
  if (isCloudEditionActive()) {
    return true
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { metadata: true },
  })

  if (!tenant) {
    return false
  }

  const metadata = parseTenantMetadata(tenant.metadata)
  return Boolean(metadata.smtp?.host)
}

/**
 * Get verification status from user metadata
 * Returns:
 * - 'verified': email is verified
 * - 'pending': email verification is in progress (not yet verified)
 * - 'legacy': user existed before verification was enabled (emailVerified is undefined)
 */
export function getVerificationStatus(
  metadata: { emailVerified?: boolean } | null | undefined
): VerificationStatus {
  if (!metadata) {
    return 'legacy'
  }

  if (metadata.emailVerified === true) {
    return 'verified'
  }

  if (metadata.emailVerified === false) {
    return 'pending'
  }

  // emailVerified === undefined means legacy user (created before verification was enabled)
  return 'legacy'
}

/**
 * Generate verification token, save to user metadata, and return the token
 */
export async function generateVerificationToken(
  userId: string,
  userType: 'student' | 'staff'
): Promise<string> {
  const token = nanoid(32)
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours

  if (userType === 'staff') {
    const current = await prisma.staff.findUnique({
      where: { id: userId },
      select: { metadata: true },
    })

    await prisma.staff.update({
      where: { id: userId },
      data: {
        metadata: updateUserMetadata(current?.metadata ?? null, {
          emailVerificationToken: token,
          emailVerificationExpiresAt: expiresAt.toISOString(),
          emailVerified: false,
        }),
      },
    })
  } else {
    const current = await prisma.student.findUnique({
      where: { id: userId },
      select: { metadata: true },
    })

    await prisma.student.update({
      where: { id: userId },
      data: {
        metadata: updateUserMetadata(current?.metadata ?? null, {
          emailVerificationToken: token,
          emailVerificationExpiresAt: expiresAt.toISOString(),
          emailVerified: false,
        }),
      },
    })
  }

  return token
}

/**
 * Send verification email to user
 */
export async function sendVerificationEmail(
  email: string,
  token: string,
  tenantId: string,
  locale: EmailLocale = 'en'
): Promise<boolean> {
  const emailService = getEmailService(tenantId)
  return emailService.sendEmailVerification(email, token, locale)
}

/**
 * Find user by verification token (searches both Staff and Student tables)
 */
export async function findUserByVerificationToken(
  token: string,
  userType?: 'student' | 'staff'
): Promise<{
  id: string
  email: string
  tenantId: string
  metadata: Prisma.JsonValue
  type: 'student' | 'staff'
} | null> {
  // If type is specified, search only that table
  if (userType === 'staff' || !userType) {
    const staff = await prisma.staff.findFirst({
      where: {
        metadata: {
          path: ['emailVerificationToken'],
          equals: token,
        },
      },
      select: { id: true, email: true, tenantId: true, metadata: true },
    })

    if (staff) {
      return { ...staff, type: 'staff' }
    }
  }

  if (userType === 'student' || !userType) {
    const student = await prisma.student.findFirst({
      where: {
        metadata: {
          path: ['emailVerificationToken'],
          equals: token,
        },
      },
      select: { id: true, email: true, tenantId: true, metadata: true },
    })

    if (student) {
      return { ...student, type: 'student' }
    }
  }

  return null
}

/**
 * Find user by email for resend verification
 */
export async function findUserByEmailForResend(
  email: string,
  tenantId: string,
  userType: 'student' | 'staff'
): Promise<{
  id: string
  email: string
  tenantId: string
  metadata: Prisma.JsonValue
} | null> {
  if (userType === 'staff') {
    return prisma.staff.findUnique({
      where: { tenantId_email: { tenantId, email } },
      select: { id: true, email: true, tenantId: true, metadata: true },
    })
  }

  return prisma.student.findUnique({
    where: { tenantId_email: { tenantId, email } },
    select: { id: true, email: true, tenantId: true, metadata: true },
  })
}

/**
 * Mark email as verified and clear verification token
 */
export async function markEmailAsVerified(
  userId: string,
  userType: 'student' | 'staff',
  currentMetadata: Prisma.JsonValue
): Promise<void> {
  const updateData = {
    metadata: updateUserMetadata(currentMetadata, {
      emailVerified: true,
      emailVerifiedAt: new Date().toISOString(),
      emailVerificationToken: undefined,
      emailVerificationExpiresAt: undefined,
    }),
  }

  if (userType === 'staff') {
    await prisma.staff.update({ where: { id: userId }, data: updateData })
  } else {
    await prisma.student.update({ where: { id: userId }, data: updateData })
  }
}
