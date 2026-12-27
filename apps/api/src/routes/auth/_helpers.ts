import { Prisma } from '@prisma/client'
import { prisma } from '../../lib/prisma'
import { validateEmail } from '../../lib/validation'
import { isCloudEditionActive } from '../../lib/edition'
import type { EmailLocale } from '../../lib/email'
import type { UserContext } from '../../types/hono'

export type AuthContext = { Variables: { user: UserContext } }

/**
 * Parse Accept-Language header and return supported locale
 * Supports: en, ru (default: en)
 */
export function getLocaleFromHeader(acceptLanguage: string | undefined): EmailLocale {
  if (!acceptLanguage) return 'en'

  // Parse Accept-Language: "en-US,en;q=0.9,ru;q=0.8" → ['en-US', 'en', 'ru']
  const languages = acceptLanguage
    .split(',')
    .map(lang => (lang.split(';')[0] ?? '').trim().toLowerCase())

  // Find first supported language
  for (const lang of languages) {
    if (lang.startsWith('ru')) return 'ru'
    if (lang.startsWith('en')) return 'en'
  }

  return 'en'
}

export function validateAuthInput(email: string, password?: string) {
  if (!email) {
    return { error: 'Email is required', status: 400 as const }
  }
  if (!password) {
    return { error: 'Password is required', status: 400 as const }
  }

  const normalizedEmail = email.trim().toLowerCase()

  if (!validateEmail(normalizedEmail)) {
    return { error: 'Invalid email format', status: 400 as const }
  }

  return { email: normalizedEmail, error: null, status: null }
}

export function handleAuthError(error: unknown) {
  console.error('Auth error:', error instanceof Error ? error.message : 'Unknown error')
  return { error: 'Internal server error', status: 500 as const }
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

export async function getDefaultTenant() {
  // Community edition is single-tenant, so get the first (and only) tenant
  // This supports both new installations (slug: 'cosmic') and existing ones (slug: 'default')
  const tenant = await prisma.tenant.findFirst({
    select: { id: true, slug: true }
  })
  if (!tenant) {
    throw new Error('No tenant found. Please run setup first.')
  }
  return tenant
}

export async function getDefaultTenantId() {
  const tenant = await getDefaultTenant()
  return tenant.id
}

// User lookup result type for password reset operations
export type PasswordResetUser = {
  user: { id: string; email: string; metadata: Prisma.JsonValue; tenantId: string }
  userType: 'student' | 'staff'
} | null

/**
 * Find user by email for password reset (auto-detects student/staff)
 */
export async function findUserByEmailForPasswordReset(email: string): Promise<PasswordResetUser> {
  if (isCloudEditionActive()) {
    // Cloud Edition: search across all tenants by email
    const student = await prisma.student.findFirst({
      where: { email },
      select: { id: true, email: true, metadata: true, tenantId: true }
    })
    if (student) return { user: student, userType: 'student' }

    const staff = await prisma.staff.findFirst({
      where: { email },
      select: { id: true, email: true, metadata: true, tenantId: true }
    })
    if (staff) return { user: staff, userType: 'staff' }
  } else {
    // Community Edition: search in default tenant
    const tenantId = await getDefaultTenantId()

    const student = await prisma.student.findUnique({
      where: { tenantId_email: { tenantId, email } },
      select: { id: true, email: true, metadata: true, tenantId: true }
    })
    if (student) return { user: student, userType: 'student' }

    const staff = await prisma.staff.findUnique({
      where: { tenantId_email: { tenantId, email } },
      select: { id: true, email: true, metadata: true, tenantId: true }
    })
    if (staff) return { user: staff, userType: 'staff' }
  }

  return null
}

// Token lookup result type
export type TokenLookupUser = {
  user: { id: string; email: string; tenantId: string; metadata: Prisma.JsonValue; passwordHash?: string | null }
  userType: 'student' | 'staff'
} | null

/**
 * Find user by password reset token (auto-detects student/staff)
 */
export async function findUserByPasswordResetToken(token: string): Promise<TokenLookupUser> {
  const student = await prisma.student.findFirst({
    where: {
      metadata: {
        path: ['passwordResetToken'],
        equals: token
      }
    },
    select: { id: true, email: true, tenantId: true, metadata: true, passwordHash: true }
  })
  if (student) return { user: student, userType: 'student' }

  const staff = await prisma.staff.findFirst({
    where: {
      metadata: {
        path: ['passwordResetToken'],
        equals: token
      }
    },
    select: { id: true, email: true, tenantId: true, metadata: true, passwordHash: true }
  })
  if (staff) return { user: staff, userType: 'staff' }

  return null
}
