import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { requireAdmin } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import { parseTenantMetadata, updateTenantMetadata } from '../../lib/metadata'
import { getDisplayName } from '../curriculum/utils'
import { getEmailService } from '../../lib/email/email-service'
import { isValidUrl, getCertificateSettings, calculateCourseProgress, createCertificateSafe } from './utils'

type CertificatesContext = { Variables: { user: UserContext } }

const admin = new Hono<CertificatesContext>()

// GET /settings - Get certificate settings (any authenticated user)
admin.get('/settings', async (c) => {
  try {
    const user = c.get('user')

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)
    const settings = getCertificateSettings(metadata)

    return c.json({ settings })
  } catch (error) {
    console.error('[certificates/settings]', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// PATCH /settings - Update certificate settings (admin only)
admin.patch('/settings', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()

    // Validate signatureType if provided
    if (body.signatureType !== undefined && !['text', 'image'].includes(body.signatureType)) {
      return c.json({ error: 'signatureType must be "text" or "image"' }, 400)
    }

    // Validate boolean fields if provided
    if (body.enabled !== undefined && typeof body.enabled !== 'boolean') {
      return c.json({ error: 'enabled must be a boolean' }, 400)
    }
    if (body.allowStudentGeneration !== undefined && typeof body.allowStudentGeneration !== 'boolean') {
      return c.json({ error: 'allowStudentGeneration must be a boolean' }, 400)
    }

    // Validate URL fields if provided
    const urlFields = ['signatureImageUrl', 'customLogoUrl', 'illustrationUrl']
    for (const field of urlFields) {
      if (body[field] !== undefined && body[field] !== null) {
        if (typeof body[field] !== 'string') {
          return c.json({ error: `${field} must be a string` }, 400)
        }
        // Validate URL format if not empty
        if (body[field] !== '' && !isValidUrl(body[field])) {
          return c.json({ error: `${field} must be a valid URL` }, 400)
        }
      }
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const currentMetadata = parseTenantMetadata(tenant.metadata)
    const currentSettings = currentMetadata.certificates

    // Build new settings with explicit defaults to ensure proper types
    // Use 'in' check for optional string fields to allow explicit null values (for deletion)
    const newSettings: NonNullable<ReturnType<typeof parseTenantMetadata>['certificates']> = {
      enabled: body.enabled ?? currentSettings?.enabled ?? true,
      minProgressPercent: body.minProgressPercent !== undefined
        ? Math.min(100, Math.max(50, Number(body.minProgressPercent) || 80))
        : (currentSettings?.minProgressPercent ?? 80),
      allowStudentGeneration: body.allowStudentGeneration ?? currentSettings?.allowStudentGeneration ?? true,
      signatureType: body.signatureType ?? currentSettings?.signatureType ?? 'text',
      signatureText: 'signatureText' in body ? body.signatureText : currentSettings?.signatureText,
      signatureImageUrl: 'signatureImageUrl' in body ? body.signatureImageUrl : currentSettings?.signatureImageUrl,
      customLogoUrl: 'customLogoUrl' in body ? body.customLogoUrl : currentSettings?.customLogoUrl,
      illustrationUrl: 'illustrationUrl' in body ? body.illustrationUrl : currentSettings?.illustrationUrl
    }

    const updatedMetadata = updateTenantMetadata(tenant.metadata, {
      certificates: newSettings
    })

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: { metadata: updatedMetadata }
    })

    return c.json({ settings: getCertificateSettings({ certificates: newSettings }) })
  } catch (error) {
    console.error('[certificates/settings]', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// POST /issue - Manually issue certificate to a student (admin/teacher only)
admin.post('/issue', async (c) => {
  try {
    const user = c.get('user')

    // Only admins and teachers can manually issue certificates
    if (!user.roles.includes('admin') && !user.roles.includes('teacher')) {
      return c.json({ error: 'Forbidden' }, 403)
    }

    const body = await c.req.json()
    const { studentId, courseId, locale = 'ru', bypassProgress = false } = body

    if (!studentId || !courseId) {
      return c.json({ error: 'studentId and courseId are required' }, 400)
    }

    // Validate studentId is a valid UUID format
    if (typeof studentId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(studentId)) {
      return c.json({ error: 'Invalid student ID format' }, 400)
    }

    // Validate locale
    const validLocales = ['ru', 'en']
    if (!validLocales.includes(locale)) {
      return c.json({ error: `locale must be one of: ${validLocales.join(', ')}` }, 400)
    }

    const parsedCourseId = parseInt(courseId)
    if (isNaN(parsedCourseId)) {
      return c.json({ error: 'Invalid course ID' }, 400)
    }

    // Get tenant with settings
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: {
        id: true,
        slug: true,
        metadata: true,
        schoolName: true,
        schoolLogo: true
      }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)
    const settings = getCertificateSettings(metadata)

    // Check feature flag
    const featureFlag = await prisma.featureFlag.findUnique({
      where: {
        tenantId_key: {
          tenantId: user.tenantId,
          key: 'certificates'
        }
      }
    })

    if (featureFlag && !featureFlag.enabled) {
      return c.json({ error: 'Certificates are disabled' }, 403)
    }

    // Verify student belongs to tenant
    const student = await prisma.student.findFirst({
      where: {
        id: studentId,
        tenantId: user.tenantId
      },
      select: { id: true, firstName: true, lastName: true, email: true }
    })

    if (!student) {
      return c.json({ error: 'Student not found' }, 404)
    }

    // Verify course belongs to tenant
    const course = await prisma.course.findFirst({
      where: {
        id: parsedCourseId,
        tenantId: user.tenantId,
        isActive: true
      },
      select: { id: true, title: true }
    })

    if (!course) {
      return c.json({ error: 'Course not found' }, 404)
    }

    // Check if certificate already exists
    const existingCert = await prisma.certificate.findUnique({
      where: {
        studentId_courseId: {
          studentId,
          courseId: parsedCourseId
        }
      }
    })

    if (existingCert) {
      // Reflect current profile name + course title, not the stored snapshot
      return c.json({
        certificate: {
          id: existingCert.id,
          code: existingCert.code,
          courseId: existingCert.courseId,
          courseName: course.title,
          studentName: getDisplayName(student),
          issuedAt: existingCert.issuedAt.toISOString(),
          progressPercent: existingCert.progressPercent,
          locale: existingCert.locale
        },
        alreadyExisted: true,
        settings: {
          schoolName: tenant.schoolName,
          schoolLogo: settings.customLogoUrl || tenant.schoolLogo,
          signatureType: settings.signatureType,
          signatureText: settings.signatureText,
          signatureImageUrl: settings.signatureImageUrl,
          illustrationUrl: settings.illustrationUrl
        }
      })
    }

    // Calculate progress
    const progress = await calculateCourseProgress(studentId, parsedCourseId)

    // Check progress unless bypassed by admin
    if (!bypassProgress && progress < settings.minProgressPercent) {
      return c.json({
        error: 'Insufficient progress',
        progress,
        minProgress: settings.minProgressPercent
      }, 403)
    }

    // Generate certificate (with race condition handling)
    const studentName = getDisplayName(student)

    const { certificate, alreadyExisted } = await createCertificateSafe({
      studentId,
      courseId: parsedCourseId,
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      schoolName: tenant.schoolName,
      progressPercent: progress,
      studentName,
      courseName: course.title,
      locale,
      metadata: {
        issuedBy: user.userId,
        issuedByEmail: user.email,
        bypassedProgress: bypassProgress && progress < settings.minProgressPercent
      }
    })

    return c.json({
      certificate: {
        id: certificate.id,
        code: certificate.code,
        courseId: certificate.courseId,
        courseName: course.title,
        studentName,
        issuedAt: certificate.issuedAt.toISOString(),
        progressPercent: certificate.progressPercent,
        locale: certificate.locale
      },
      alreadyExisted,
      settings: {
        schoolName: tenant.schoolName,
        schoolLogo: settings.customLogoUrl || tenant.schoolLogo,
        signatureType: settings.signatureType,
        signatureText: settings.signatureText,
        signatureImageUrl: settings.signatureImageUrl,
        illustrationUrl: settings.illustrationUrl
      }
    })
  } catch (error) {
    console.error('[certificates/issue]', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// GET /course/:courseId - Get certificates for a course (teacher/admin)
admin.get('/course/:courseId', async (c) => {
  try {
    const user = c.get('user')

    if (!user.roles.includes('admin') && !user.roles.includes('teacher')) {
      return c.json({ error: 'Forbidden' }, 403)
    }

    const courseId = parseInt(c.req.param('courseId'))

    if (isNaN(courseId)) {
      return c.json({ error: 'Invalid course ID' }, 400)
    }

    // Verify course belongs to tenant
    const course = await prisma.course.findFirst({
      where: {
        id: courseId,
        tenantId: user.tenantId
      }
    })

    if (!course) {
      return c.json({ error: 'Course not found' }, 404)
    }

    const certs = await prisma.certificate.findMany({
      where: {
        courseId,
        tenantId: user.tenantId
      },
      include: {
        student: {
          select: { firstName: true, lastName: true, email: true }
        }
      },
      orderBy: { issuedAt: 'desc' }
    })

    // Always use fresh data from related tables
    return c.json({
      certificates: certs.map(cert => ({
        id: cert.id,
        code: cert.code,
        studentName: getDisplayName(cert.student),
        issuedAt: cert.issuedAt.toISOString(),
        progressPercent: cert.progressPercent
      }))
    })
  } catch (error) {
    console.error('[certificates/course]', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// GET /student/:studentId - Get certificates for a student (admin/teacher)
admin.get('/student/:studentId', async (c) => {
  try {
    const user = c.get('user')

    if (!user.roles.includes('admin') && !user.roles.includes('teacher')) {
      return c.json({ error: 'Forbidden' }, 403)
    }

    const studentId = c.req.param('studentId')

    // Verify student belongs to tenant and get fresh name
    const student = await prisma.student.findFirst({
      where: {
        id: studentId,
        tenantId: user.tenantId
      },
      select: { id: true, firstName: true, lastName: true, email: true }
    })

    if (!student) {
      return c.json({ error: 'Student not found' }, 404)
    }

    const studentName = getDisplayName(student)

    const certs = await prisma.certificate.findMany({
      where: {
        studentId,
        tenantId: user.tenantId
      },
      include: {
        course: {
          select: { title: true }
        }
      },
      orderBy: { issuedAt: 'desc' }
    })

    // Always use fresh data from related tables
    return c.json({
      certificates: certs.map(cert => ({
        id: cert.id,
        code: cert.code,
        courseName: cert.course.title,
        studentName,
        issuedAt: cert.issuedAt.toISOString(),
        progressPercent: cert.progressPercent,
        courseId: cert.courseId
      }))
    })
  } catch (error) {
    console.error('[certificates/student]', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// DELETE /:id - Delete a certificate (admin/teacher only)
admin.delete('/:id', async (c) => {
  try {
    const user = c.get('user')

    if (!user.roles.includes('admin') && !user.roles.includes('teacher')) {
      return c.json({ error: 'Forbidden' }, 403)
    }

    const id = c.req.param('id')

    // Verify certificate belongs to tenant
    const certificate = await prisma.certificate.findFirst({
      where: {
        id,
        tenantId: user.tenantId
      }
    })

    if (!certificate) {
      return c.json({ error: 'Certificate not found' }, 404)
    }

    await prisma.certificate.delete({
      where: { id }
    })

    return c.json({ success: true })
  } catch (error) {
    console.error('[certificates/delete]', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// POST /:id/send - Send certificate via email (admin/teacher only)
admin.post('/:id/send', async (c) => {
  try {
    const user = c.get('user')

    if (!user.roles.includes('admin') && !user.roles.includes('teacher')) {
      return c.json({ error: 'Forbidden' }, 403)
    }

    const id = c.req.param('id')
    const body = await c.req.json()
    const { pdfBase64, locale = 'ru' } = body

    if (!pdfBase64 || typeof pdfBase64 !== 'string') {
      return c.json({ error: 'pdfBase64 is required' }, 400)
    }

    // Validate PDF size (max 10MB, base64 is ~37% larger than binary)
    const MAX_PDF_SIZE_BASE64 = 10 * 1024 * 1024 * 1.37 // ~13.7MB in base64
    if (pdfBase64.length > MAX_PDF_SIZE_BASE64) {
      console.warn(`[certificates/send] PDF too large: ${pdfBase64.length} base64 chars (~${Math.round(pdfBase64.length * 0.75 / 1024 / 1024)}MB) for certificate ${id}`)
      return c.json({ error: 'PDF file is too large (max 10MB)', code: 'PDF_TOO_LARGE' }, 400)
    }

    // Validate locale
    const validLocales = ['en', 'ru'] as const
    type ValidLocale = typeof validLocales[number]
    const emailLocale: ValidLocale = validLocales.includes(locale as ValidLocale) ? locale as ValidLocale : 'ru'

    // Verify certificate belongs to tenant and get related data
    const certificate = await prisma.certificate.findFirst({
      where: {
        id,
        tenantId: user.tenantId
      },
      include: {
        student: {
          select: {
            email: true,
            firstName: true,
            lastName: true
          }
        },
        course: {
          select: {
            title: true
          }
        }
      }
    })

    if (!certificate) {
      return c.json({ error: 'Certificate not found' }, 404)
    }

    if (!certificate.student.email) {
      return c.json({ error: 'Student has no email address' }, 400)
    }

    // Convert base64 to buffer
    const pdfBuffer = Buffer.from(pdfBase64, 'base64')

    // Send email
    const emailService = getEmailService(user.tenantId)
    const result = await emailService.sendCertificate(
      certificate.student.email,
      {
        studentName: getDisplayName(certificate.student),
        courseName: certificate.course.title,
        certificateCode: certificate.code,
        pdfBuffer
      },
      emailLocale
    )

    if (!result.success) {
      return c.json({ error: result.error || 'Failed to send email' }, 500)
    }

    return c.json({ success: true })
  } catch (error) {
    console.error('[certificates/send]', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

export default admin
