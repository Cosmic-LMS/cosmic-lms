import { Hono } from 'hono'
import { Prisma } from '@prisma/client'
import { prisma } from '../../lib/prisma'
import { verifyPassword, generateToken, type UserType } from '../../lib/auth'
import { authMiddleware } from '../../middleware/auth'
import { authRateLimit } from '../../middleware/rateLimit'
import { parseUserMetadata, updateUserMetadata, isTokenValid } from '../../lib/metadata'
import { validateBody, LoginSchema } from '../../lib/validation'
import {
  isEmailVerificationRequired,
  getVerificationStatus,
} from '../../lib/email-verification'
import { getEmailService, getEmailTranslations } from '../../lib/email'
import { nanoid } from 'nanoid'
import {
  handleAuthError,
  getDefaultTenant,
  getLocaleFromHeader,
  type AuthContext,
} from './_helpers'

const login = new Hono<AuthContext>()

// Unified Login (Community Edition - uses default tenant)
// Note: In Cloud Edition, this route is overridden by cloud/api/routes/auth-override.ts
login.post('/login', authRateLimit, async (c) => {
  try {
    const validation = await validateBody(c, LoginSchema)
    if (!validation.success) {
      return validation.response
    }

    const { email, password, type, staffFallback, locale: bodyLocale } = validation.data
    let userType: UserType = type as UserType

    // Login to default tenant
    const tenant = await getDefaultTenant()
    const tenantId = tenant.id

    let user: {
      id: string
      email: string
      firstName: string | null
      lastName: string | null
      passwordHash: string | null
      tenantId: string
      isActive?: boolean
      status?: string
      roles?: string[]
      metadata?: Prisma.JsonValue
    } | null = null
    let roles: string[] = []

    if (userType === 'staff') {
      const staff = await prisma.staff.findUnique({
        where: {
          tenantId_email: {
            tenantId,
            email
          }
        }
      })
      if (staff) {
        user = staff
        roles = staff.roles.map(r => r.toString())
      }
    } else {
      const student = await prisma.student.findUnique({
        where: {
          tenantId_email: {
            tenantId,
            email
          }
        }
      })
      if (student) {
        user = student
        roles = ['student']
      }
    }

    // Check if user exists but has no password (migrated user)
    if (user && !user.passwordHash && userType === 'student') {
      // Reuse the pending token if the user already has a live one: a login
      // attempt must never invalidate a link that was mailed out earlier
      // (password setup and password reset share this single token slot).
      const currentMetadata = parseUserMetadata(user.metadata ?? null)
      const hasLiveToken = isTokenValid(
        currentMetadata.passwordResetToken,
        currentMetadata.passwordResetExpiresAt
      )

      const token = hasLiveToken ? currentMetadata.passwordResetToken! : nanoid(32)
      const defaultExpiresAt = Date.now() + 24 * 60 * 60 * 1000 // 24 hours
      const currentExpiresAt = hasLiveToken
        ? new Date(currentMetadata.passwordResetExpiresAt!).getTime()
        : 0
      const expiresAt = new Date(Math.max(defaultExpiresAt, currentExpiresAt))

      await prisma.student.update({
        where: { id: user.id },
        data: {
          metadata: updateUserMetadata(user.metadata ?? null, {
            passwordResetToken: token,
            passwordResetExpiresAt: expiresAt.toISOString(),
          })
        }
      })

      // Send password setup email
      const locale = bodyLocale || getLocaleFromHeader(c.req.header('Accept-Language'))
      const emailService = getEmailService(user.tenantId)
      await emailService.sendPasswordSetup(user.email, token, locale)

      const t = getEmailTranslations(locale)
      return c.json({
        error: t.passwordSetup.loginError,
        code: 'PASSWORD_NOT_SET',
        email: user.email,
      }, 403)
    }

    let isValidPassword = user && user.passwordHash
      ? await verifyPassword(password, user.passwordHash)
      : false

    // The sign-in page opens on the learner tab, so an owner or a teacher often
    // submits there. Done here, not as a second request, to cost one attempt.
    if (!isValidPassword && userType === 'student' && staffFallback) {
      const staff = await prisma.staff.findUnique({
        where: { tenantId_email: { tenantId, email } }
      })
      if (staff?.passwordHash && await verifyPassword(password, staff.passwordHash)) {
        user = staff
        roles = staff.roles.map(r => r.toString())
        userType = 'staff'
        isValidPassword = true
      }
    }

    if (!user || (user.isActive === false) || (user.status && user.status !== 'active') || !isValidPassword) {
      return c.json({ error: 'Invalid credentials' }, 401)
    }

    // Check email verification status (Community: only for students if SMTP configured)
    const verificationRequired = await isEmailVerificationRequired(tenantId)

    if (verificationRequired && userType === 'student') {
      const metadata = parseUserMetadata(user.metadata ?? null)
      const verificationStatus = getVerificationStatus(metadata)

      if (verificationStatus === 'pending') {
        return c.json({
          error: 'Please verify your email before logging in',
          code: 'EMAIL_NOT_VERIFIED',
          email: user.email,
          canResend: true,
        }, 403)
      }
      // 'legacy' and 'verified' users can proceed
    }

    // Update last login if staff (Student doesn't have lastLoginAt in schema currently)
    if (userType === 'staff') {
      await prisma.staff.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() }
      })
    }

    const token = generateToken(
      user.id,
      user.email,
      roles,
      user.tenantId,
      tenant.slug,
      userType
    )

    return c.json({
      message: 'Login successful',
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        roles: roles,
        tenantId: user.tenantId
      },
      token
    })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

login.get('/me', authMiddleware, async (c) => {
  try {
    const user = c.get('user')

    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401)
    }

    // Try to find in Staff first, then Student
    let dbUser: {
      id: string
      email: string
      firstName: string | null
      lastName: string | null
      avatarUrl: string | null
      roles?: string[]
      createdAt: Date
      tenantId: string
    } | null = await prisma.staff.findUnique({
      where: { id: user.userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
        roles: true,
        createdAt: true,
        tenantId: true
      }
    })

    if (dbUser && dbUser.roles) {
      return c.json({
        id: dbUser.id,
        email: dbUser.email,
        firstName: dbUser.firstName,
        lastName: dbUser.lastName,
        avatarUrl: dbUser.avatarUrl,
        roles: dbUser.roles.map((r: string) => r.toString()),
        tenantId: dbUser.tenantId
      })
    }

    // If not staff, try student
    const dbStudent = await prisma.student.findUnique({
      where: { id: user.userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
        createdAt: true,
        tenantId: true
      }
    })

    if (dbStudent) {
      return c.json({
        id: dbStudent.id,
        email: dbStudent.email,
        firstName: dbStudent.firstName,
        lastName: dbStudent.lastName,
        avatarUrl: dbStudent.avatarUrl,
        roles: ['student'],
        tenantId: dbStudent.tenantId
      })
    }

    return c.json({ error: 'User not found' }, 404)
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

// Sliding session: issue a fresh token for an already-authenticated user.
// Claims are rebuilt from the DB, never copied from the presented token: the
// old copy-through let a demoted admin keep `admin` forever by refreshing.
login.post('/refresh', authMiddleware, async (c) => {
  const user = c.get('user')

  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  let account: { email: string; roles: string[]; tenantId: string } | null = null
  if (user.type === 'staff') {
    const staff = await prisma.staff.findUnique({
      where: { id: user.userId },
      select: { email: true, roles: true, tenantId: true, isActive: true },
    })
    if (staff?.isActive) {
      account = { email: staff.email, roles: staff.roles.map((r) => r.toString()), tenantId: staff.tenantId }
    }
  } else {
    const student = await prisma.student.findUnique({
      where: { id: user.userId },
      select: { email: true, tenantId: true, status: true },
    })
    if (student?.status === 'active') {
      account = { email: student.email, roles: ['student'], tenantId: student.tenantId }
    }
  }

  if (!account || account.tenantId !== user.tenantId) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  const tenant = await prisma.tenant.findUnique({ where: { id: account.tenantId }, select: { slug: true } })

  const token = generateToken(
    user.userId,
    account.email,
    account.roles,
    account.tenantId,
    tenant?.slug ?? user.tenantSlug ?? '',
    user.type
  )

  return c.json({ token })
})

export default login
