import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { hashPassword, generateToken } from '../../lib/auth'
import { authRateLimit } from '../../middleware/rateLimit'
import { validateBody, StaffRegisterSchema, StudentRegisterSchema } from '../../lib/validation'
import { updateUserMetadata } from '../../lib/metadata'
import {
  isEmailVerificationRequired,
  generateVerificationToken,
  sendVerificationEmail,
} from '../../lib/email-verification'
import {
  handleAuthError,
  getLocaleFromHeader,
  getDefaultTenant,
  type AuthContext,
} from './_helpers'

const register = new Hono<AuthContext>()

// Staff Registration (Community Edition - uses default tenant)
// Note: In Cloud Edition, this route is overridden by cloud/api/routes/auth-override.ts
register.post('/staff/register', authRateLimit, async (c) => {
  try {
    const validation = await validateBody(c, StaffRegisterSchema)
    if (!validation.success) {
      return validation.response
    }

    // `roles` from the request body is deliberately ignored: self-registration
    // must never choose its own privileges (admins promote via /auth/roles).
    const { email, password, firstName, lastName, timezone } = validation.data
    const tenant = await getDefaultTenant()
    const tenantId = tenant.id

    const existingStaff = await prisma.staff.findUnique({
      where: {
        tenantId_email: {
          tenantId,
          email
        }
      }
    })

    if (existingStaff) {
      return c.json({ error: 'Staff with this email already exists' }, 409)
    }

    const passwordHash = await hashPassword(password)

    // Check if this is the first staff member in this tenant
    const staffCount = await prisma.staff.count({
      where: { tenantId }
    })
    const defaultRoles = staffCount === 0
      ? ['admin', 'teacher', 'student']
      : ['student'] // Default for subsequent staff (needs admin to promote)

    const roles = defaultRoles

    const staff = await prisma.staff.create({
      data: {
        tenantId,
        email,
        passwordHash,
        firstName: firstName || null,
        lastName: lastName || null,
        roles: roles as ('student' | 'teacher' | 'admin')[],
        ...(timezone && { metadata: updateUserMetadata(null, { timezone }) }),
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        roles: true,
        createdAt: true,
        tenantId: true
      }
    })

    const token = generateToken(
      staff.id,
      staff.email,
      staff.roles.map(r => r.toString()),
      staff.tenantId,
      tenant.slug,
      'staff'
    )

    return c.json({
      message: 'Staff created successfully',
      user: staff,
      token
    }, 201)
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

// Student Registration (Community Edition - uses default tenant)
// Note: In Cloud Edition, this route is overridden by cloud/api/routes/auth-override.ts
register.post('/student/register', authRateLimit, async (c) => {
  try {
    const validation = await validateBody(c, StudentRegisterSchema)
    if (!validation.success) {
      return validation.response
    }

    const { email, password, firstName, lastName, timezone } = validation.data
    const tenant = await getDefaultTenant()
    const tenantId = tenant.id

    // Check only default tenant for existing student
    const existingStudent = await prisma.student.findUnique({
      where: {
        tenantId_email: {
          tenantId,
          email
        }
      }
    })

    if (existingStudent) {
      return c.json({ error: 'Student with this email already exists' }, 409)
    }

    const passwordHash = await hashPassword(password)

    const student = await prisma.student.create({
      data: {
        tenantId,
        email,
        passwordHash,
        firstName: firstName || null,
        lastName: lastName || null,
        status: 'active',
        ...(timezone && { metadata: updateUserMetadata(null, { timezone }) }),
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        createdAt: true,
        tenantId: true
      }
    })

    // Auto-enroll in all public courses
    const publicCourses = await prisma.course.findMany({
      where: {
        tenantId,
        isPublic: true,
        isActive: true
      },
      select: { id: true }
    })

    if (publicCourses.length > 0) {
      await prisma.enrollment.createMany({
        data: publicCourses.map(course => ({
          studentId: student.id,
          courseId: course.id,
          status: 'active' as const,
          startedAt: new Date()
        })),
        skipDuplicates: true
      })
    }

    // Check if email verification is required (Community: only if SMTP configured)
    const verificationRequired = await isEmailVerificationRequired(tenantId)

    if (verificationRequired) {
      // Generate verification token and send email
      const verificationToken = await generateVerificationToken(student.id, 'student')
      const locale = getLocaleFromHeader(c.req.header('Accept-Language'))
      await sendVerificationEmail(student.email, verificationToken, tenantId, locale)

      // Return success WITHOUT JWT token - user must verify email first
      return c.json({
        message: 'Registration successful. Please check your email to verify your account.',
        requiresVerification: true,
        email: student.email,
      }, 201)
    }

    // No verification required - generate token for student (default role 'student')
    const token = generateToken(
      student.id,
      student.email,
      ['student'],
      student.tenantId,
      tenant.slug,
      'student'
    )

    return c.json({
      message: 'Student created successfully',
      user: { ...student, roles: ['student'] },
      token
    }, 201)
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

export default register
