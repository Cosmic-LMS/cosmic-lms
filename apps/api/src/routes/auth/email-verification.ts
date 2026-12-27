import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { generateToken } from '../../lib/auth'
import { getEmailService } from '../../lib/email'
import { isCloudEditionActive } from '../../lib/edition'
import { parseUserMetadata, updateUserMetadata, isTokenValid } from '../../lib/metadata'
import { nanoid } from 'nanoid'
import { authMiddleware } from '../../middleware/auth'
import { authRateLimit } from '../../middleware/rateLimit'
import { validateBody, VerifyEmailSchema, ResendVerificationSchema } from '../../lib/validation'
import {
  isEmailVerificationRequired,
  generateVerificationToken,
  sendVerificationEmail,
  findUserByVerificationToken,
  findUserByEmailForResend,
  markEmailAsVerified,
} from '../../lib/email-verification'
import {
  handleAuthError,
  getLocaleFromHeader,
  getDefaultTenantId,
  type AuthContext,
} from './_helpers'

const emailVerification = new Hono<AuthContext>()

// Request email verification (requires auth)
emailVerification.post('/request', authMiddleware, async (c) => {
  try {
    const user = c.get('user')

    // Only students can verify email (staff are pre-verified)
    if (user.type !== 'student') {
      return c.json({ error: 'Only students can verify email' }, 400)
    }

    const student = await prisma.student.findUnique({
      where: { id: user.id },
      select: { email: true, metadata: true, tenantId: true }
    })

    if (!student) {
      return c.json({ error: 'Student not found' }, 404)
    }

    const metadata = parseUserMetadata(student.metadata)

    // Check if already verified
    if (metadata.emailVerified) {
      return c.json({ message: 'Email already verified' })
    }

    // Generate verification token
    const token = nanoid(32)
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours

    // Update student metadata with token
    await prisma.student.update({
      where: { id: user.id },
      data: {
        metadata: updateUserMetadata(student.metadata, {
          emailVerificationToken: token,
          emailVerificationExpiresAt: expiresAt.toISOString(),
        })
      }
    })

    // Send verification email
    const locale = getLocaleFromHeader(c.req.header('Accept-Language'))
    const emailService = getEmailService(student.tenantId)

    await emailService.sendEmailVerification(student.email, token, locale)

    return c.json({ message: 'Verification email sent' })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

// Confirm email verification (public endpoint)
emailVerification.post('/confirm', authRateLimit, async (c) => {
  try {
    // Validate request body with Zod
    const validation = await validateBody(c, VerifyEmailSchema)
    if (!validation.success) {
      return validation.response
    }

    const { token, type } = validation.data

    // Find user by token (searches both Staff and Student tables)
    const user = await findUserByVerificationToken(token, type as 'student' | 'staff' | undefined)

    if (!user) {
      return c.json({ error: 'Invalid or expired token' }, 400)
    }

    const metadata = parseUserMetadata(user.metadata)

    // Validate token expiry
    if (!isTokenValid(metadata.emailVerificationToken, metadata.emailVerificationExpiresAt)) {
      return c.json({ error: 'Token expired' }, 400)
    }

    // Mark email as verified
    await markEmailAsVerified(user.id, user.type, user.metadata)

    // Auto-login: Get full user data and generate JWT token
    let roles: string[] = ['student']
    let firstName: string | null = null
    let lastName: string | null = null

    if (user.type === 'staff') {
      const staff = await prisma.staff.findUnique({
        where: { id: user.id },
        select: { roles: true, firstName: true, lastName: true }
      })
      if (staff) {
        roles = staff.roles.map(r => r.toString())
        firstName = staff.firstName
        lastName = staff.lastName
      }
    } else {
      const student = await prisma.student.findUnique({
        where: { id: user.id },
        select: { firstName: true, lastName: true }
      })
      if (student) {
        firstName = student.firstName
        lastName = student.lastName
      }
    }

    // Get tenant slug for token
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { slug: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 400)
    }

    // Generate JWT token for auto-login
    const jwtToken = generateToken(
      user.id,
      user.email,
      roles,
      user.tenantId,
      tenant.slug,
      user.type
    )

    return c.json({
      message: 'Email verified successfully',
      userType: user.type,
      token: jwtToken,
      user: {
        id: user.id,
        email: user.email,
        firstName,
        lastName,
        roles,
      }
    })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

// Resend email verification (public endpoint - no auth required)
emailVerification.post('/resend', authRateLimit, async (c) => {
  try {
    const validation = await validateBody(c, ResendVerificationSchema)
    if (!validation.success) {
      return validation.response
    }

    const { email, type, tenantSlug } = validation.data

    // Get tenant ID based on edition
    let tenantId: string
    if (tenantSlug && isCloudEditionActive()) {
      // Cloud Edition: use provided tenant slug
      const tenant = await prisma.tenant.findUnique({
        where: { slug: tenantSlug },
        select: { id: true },
      })
      if (!tenant) {
        // Don't reveal if tenant exists (security best practice)
        return c.json({ message: 'If an account exists, a verification email has been sent' })
      }
      tenantId = tenant.id
    } else {
      // Community Edition: use default tenant
      tenantId = await getDefaultTenantId()
    }

    // Check if verification is required for this tenant
    const verificationRequired = await isEmailVerificationRequired(tenantId)
    if (!verificationRequired) {
      return c.json({ message: 'Email verification is not required' })
    }

    // Find user by email
    const user = await findUserByEmailForResend(email, tenantId, type as 'student' | 'staff')

    // Don't reveal if user exists (security best practice)
    if (!user) {
      return c.json({ message: 'If an account exists, a verification email has been sent' })
    }

    const metadata = parseUserMetadata(user.metadata)

    // Check if already verified
    if (metadata.emailVerified === true) {
      return c.json({ message: 'Email is already verified' })
    }

    // Generate new token and send email
    const token = await generateVerificationToken(user.id, type as 'student' | 'staff')
    const locale = getLocaleFromHeader(c.req.header('Accept-Language'))
    await sendVerificationEmail(email, token, tenantId, locale)

    return c.json({ message: 'If an account exists, a verification email has been sent' })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

export default emailVerification
