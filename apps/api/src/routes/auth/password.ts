import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { hashPassword, verifyPassword, generateToken } from '../../lib/auth'
import { forgetAccountStatus } from '../../lib/account-status'
import { syncPasswordToTwin, syncPasswordToCopies } from '../../lib/password-sync'
import { getEmailService } from '../../lib/email'
import { parseUserMetadata, updateUserMetadata, isTokenValid } from '../../lib/metadata'
import { nanoid } from 'nanoid'
import { passwordResetRateLimit, passwordResetConfirmRateLimit } from '../../middleware/rateLimit'
import { apiKeyAuthMiddleware, isApiKeyAuth, getApiKeyTenantId } from '../../middleware/apiKeyAuth'
import { authMiddleware } from '../../middleware/auth'
import { validateBody, ForgotPasswordSchema, ResetPasswordSchema, ChangePasswordSchema } from '../../lib/validation'
import {
  handleAuthError,
  getLocaleFromHeader,
  findUserByEmailForPasswordReset,
  findUserByPasswordResetToken,
  type AuthContext,
} from './_helpers'

const password = new Hono<AuthContext>()

// Request password reset (public endpoint)
password.post('/forgot', passwordResetRateLimit, async (c) => {
  try {
    // Validate request body with Zod
    const validation = await validateBody(c, ForgotPasswordSchema)
    if (!validation.success) {
      return validation.response
    }

    const { email: normalizedEmail } = validation.data

    // Find user (auto-detects student/staff)
    const result = await findUserByEmailForPasswordReset(normalizedEmail)

    // Don't reveal if user exists (security best practice)
    if (!result) {
      return c.json({ message: 'If an account exists, a reset email has been sent' })
    }

    const { user, userType } = result

    // Generate reset token
    const token = nanoid(32)
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000) // 1 hour

    // Update user metadata
    const updateData = {
      metadata: updateUserMetadata(user.metadata, {
        passwordResetToken: token,
        passwordResetExpiresAt: expiresAt.toISOString(),
      })
    }

    if (userType === 'staff') {
      await prisma.staff.update({ where: { id: user.id }, data: updateData })
    } else {
      await prisma.student.update({ where: { id: user.id }, data: updateData })
    }

    // Send reset email
    const locale = getLocaleFromHeader(c.req.header('Accept-Language'))
    const emailService = getEmailService(user.tenantId)

    await emailService.sendPasswordReset(user.email, token, locale)

    return c.json({ message: 'If an account exists, a reset email has been sent' })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

/**
 * Generate password reset token and return it directly (for trusted services)
 * REQUIRES API KEY AUTHENTICATION - only for external integrations
 * Use this when email verification is done externally (e.g., via Resend)
 */
password.post('/initiate', apiKeyAuthMiddleware, passwordResetRateLimit, async (c) => {
  try {
    // Require API key authentication
    if (!isApiKeyAuth(c)) {
      return c.json({ error: 'Unauthorized', code: 'API_KEY_REQUIRED' }, 401)
    }

    const tenantId = getApiKeyTenantId(c)
    if (!tenantId) {
      return c.json({ error: 'Unauthorized', code: 'INVALID_API_KEY_CONTEXT' }, 401)
    }

    const validation = await validateBody(c, ForgotPasswordSchema)
    if (!validation.success) {
      return validation.response
    }

    const { email: normalizedEmail } = validation.data

    // Find user (auto-detects student/staff)
    const result = await findUserByEmailForPasswordReset(normalizedEmail)

    if (!result) {
      return c.json({ error: 'User not found' }, 404)
    }

    const { user, userType } = result

    // Verify user belongs to the same tenant as the API key
    if (user.tenantId !== tenantId) {
      return c.json({ error: 'User not found' }, 404)
    }

    // Generate reset token
    const token = nanoid(32)
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000) // 1 hour

    // Update user metadata
    const updateData = {
      metadata: updateUserMetadata(user.metadata, {
        passwordResetToken: token,
        passwordResetExpiresAt: expiresAt.toISOString(),
      })
    }

    if (userType === 'staff') {
      await prisma.staff.update({ where: { id: user.id }, data: updateData })
    } else {
      await prisma.student.update({ where: { id: user.id }, data: updateData })
    }

    // Return token directly (no email sent)
    return c.json({ resetToken: token, expiresAt: expiresAt.toISOString() })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

// Reset password with token (public endpoint)
password.post('/reset', passwordResetConfirmRateLimit, async (c) => {
  try {
    // Validate request body with Zod
    const validation = await validateBody(c, ResetPasswordSchema)
    if (!validation.success) {
      return validation.response
    }

    const { token, password: newPassword } = validation.data

    // Find user by token (auto-detects student/staff)
    const result = await findUserByPasswordResetToken(token)

    // Two distinct failures, kept apart so the UI can explain the right one:
    // the token is unknown (already used or superseded by a newer link) vs the
    // token is known but past its expiry.
    if (!result) {
      return c.json({ error: 'Invalid reset token', code: 'RESET_TOKEN_INVALID' }, 400)
    }

    const { user, userType } = result

    const metadata = parseUserMetadata(user.metadata)

    // Validate token
    if (!isTokenValid(metadata.passwordResetToken, metadata.passwordResetExpiresAt)) {
      return c.json({ error: 'Reset token expired', code: 'RESET_TOKEN_EXPIRED' }, 400)
    }

    // Hash new password
    const passwordHash = await hashPassword(newPassword)

    // Update password and clear reset token. passwordChangedAt revokes every
    // token issued before now (e.g. one stolen before the reset).
    const passwordChangedAt = new Date()
    const updateData = {
      passwordHash,
      passwordChangedAt,
      metadata: updateUserMetadata(user.metadata, {
        passwordResetToken: undefined,
        passwordResetExpiresAt: undefined,
      })
    }

    // The reset link proves ownership of the mailbox, which both accounts share
    await prisma.$transaction(async (tx) => {
      if (userType === 'staff') {
        await tx.staff.update({ where: { id: user.id }, data: updateData })
      } else {
        await tx.student.update({ where: { id: user.id }, data: updateData })
      }
      await syncPasswordToTwin(tx, { kind: userType, tenantId: user.tenantId, email: user.email }, passwordHash, passwordChangedAt)
      // Copies of this account in other schools (cloud join-school) follow the reset
      await syncPasswordToCopies(tx, { email: user.email, previousPasswordHash: user.passwordHash }, passwordHash, passwordChangedAt)
    })
    forgetAccountStatus(user.id, userType)

    return c.json({ message: 'Password reset successfully' })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

/**
 * Change or set the password of the currently authenticated user.
 * Two modes:
 *  - user already has a password → currentPassword is required and verified;
 *  - user has no password (e.g. Google OAuth signup) → this is a first-time
 *    "set password", currentPassword is not required.
 * Works for both students and staff (both store passwordHash).
 */
password.post('/change', authMiddleware, passwordResetConfirmRateLimit, async (c) => {
  try {
    const authUser = c.get('user')

    const validation = await validateBody(c, ChangePasswordSchema)
    if (!validation.success) {
      return validation.response
    }

    const { currentPassword, newPassword } = validation.data

    const isStaff = authUser.type === 'staff'
    const dbUser = isStaff
      ? await prisma.staff.findUnique({ where: { id: authUser.userId }, select: { id: true, email: true, tenantId: true, passwordHash: true } })
      : await prisma.student.findUnique({ where: { id: authUser.userId }, select: { id: true, email: true, tenantId: true, passwordHash: true } })

    if (!dbUser) {
      return c.json({ error: 'User not found' }, 404)
    }

    // If a password already exists, the current one must be provided and correct.
    if (dbUser.passwordHash) {
      if (!currentPassword) {
        return c.json({ error: 'Current password is required', code: 'CURRENT_PASSWORD_REQUIRED' }, 400)
      }
      const ok = await verifyPassword(currentPassword, dbUser.passwordHash)
      if (!ok) {
        return c.json({ error: 'Current password is incorrect', code: 'CURRENT_PASSWORD_INVALID' }, 400)
      }
    }

    const passwordHash = await hashPassword(newPassword)
    // Revokes every other session; this one gets a fresh token below
    const passwordChangedAt = new Date()

    await prisma.$transaction(async (tx) => {
      if (isStaff) {
        await tx.staff.update({ where: { id: dbUser.id }, data: { passwordHash, passwordChangedAt } })
      } else {
        await tx.student.update({ where: { id: dbUser.id }, data: { passwordHash, passwordChangedAt } })
      }
      await syncPasswordToTwin(
        tx,
        { kind: isStaff ? 'staff' : 'student', tenantId: dbUser.tenantId, email: dbUser.email },
        passwordHash,
        passwordChangedAt
      )
      // Copies of this account in other schools (cloud join-school) follow the change
      await syncPasswordToCopies(tx, { email: dbUser.email, previousPasswordHash: dbUser.passwordHash }, passwordHash, passwordChangedAt)
    })
    forgetAccountStatus(dbUser.id, authUser.type)

    // Issued after passwordChangedAt, so it stays valid. The web app stores it
    // in the auth cookie (app/api/auth/password/change) to keep this session.
    const token = generateToken(
      authUser.userId,
      authUser.email,
      authUser.roles,
      authUser.tenantId,
      authUser.tenantSlug ?? '',
      authUser.type
    )

    return c.json({ message: 'Password changed successfully', token })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

export default password
