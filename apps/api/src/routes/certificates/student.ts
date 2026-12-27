import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { parseTenantMetadata } from '../../lib/metadata'
import { getStudentIdForUser, getDisplayName } from '../curriculum/utils'
import { getCertificateSettings, calculateCourseProgress, createCertificateSafe } from './utils'

type CertificatesContext = { Variables: { user: UserContext } }

const student = new Hono<CertificatesContext>()

// GET /my - Get student's certificates
student.get('/my', async (c) => {
  try {
    const user = c.get('user')
    const studentId = await getStudentIdForUser(user)

    if (!studentId) {
      return c.json({ certificates: [] })
    }

    // Get student for fresh name
    const studentRecord = await prisma.student.findUnique({
      where: { id: studentId },
      select: { firstName: true, lastName: true, email: true }
    })

    if (!studentRecord) {
      return c.json({ certificates: [] })
    }

    const studentName = getDisplayName(studentRecord)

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
        courseId: cert.courseId,
        courseName: cert.course.title,
        studentName,
        issuedAt: cert.issuedAt.toISOString(),
        progressPercent: cert.progressPercent,
        locale: cert.locale
      }))
    })
  } catch (error) {
    console.error('[certificates/my]', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// GET /eligibility/:courseId - Check if student can get certificate
student.get('/eligibility/:courseId', async (c) => {
  try {
    const user = c.get('user')
    const courseId = parseInt(c.req.param('courseId'))

    if (isNaN(courseId)) {
      return c.json({ error: 'Invalid course ID' }, 400)
    }

    // Get tenant settings
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)
    const settings = getCertificateSettings(metadata)

    // Check if feature flag is enabled
    const featureFlag = await prisma.featureFlag.findUnique({
      where: {
        tenantId_key: {
          tenantId: user.tenantId,
          key: 'certificates'
        }
      }
    })

    if (featureFlag && !featureFlag.enabled) {
      return c.json({
        eligible: false,
        reason: 'certificates_disabled',
        progress: 0,
        minProgress: settings.minProgressPercent
      })
    }

    const studentId = await getStudentIdForUser(user)

    if (!studentId) {
      return c.json({
        eligible: false,
        reason: 'no_student_profile',
        progress: 0,
        minProgress: settings.minProgressPercent
      })
    }

    // Check if certificate already exists
    const existingCert = await prisma.certificate.findUnique({
      where: {
        studentId_courseId: {
          studentId,
          courseId
        }
      }
    })

    if (existingCert) {
      return c.json({
        eligible: true,
        alreadyIssued: true,
        certificate: {
          id: existingCert.id,
          code: existingCert.code,
          issuedAt: existingCert.issuedAt.toISOString()
        },
        progress: existingCert.progressPercent,
        minProgress: settings.minProgressPercent
      })
    }

    // Calculate progress
    const progress = await calculateCourseProgress(studentId, courseId)

    const eligible = progress >= settings.minProgressPercent && settings.allowStudentGeneration

    return c.json({
      eligible,
      alreadyIssued: false,
      progress,
      minProgress: settings.minProgressPercent,
      ...(progress < settings.minProgressPercent && { reason: 'insufficient_progress' }),
      ...(!settings.allowStudentGeneration && { reason: 'generation_disabled' })
    })
  } catch (error) {
    console.error('[certificates/eligibility]', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// POST /generate/:courseId - Generate certificate
student.post('/generate/:courseId', async (c) => {
  try {
    const user = c.get('user')
    const courseId = parseInt(c.req.param('courseId'))
    const body = await c.req.json().catch(() => ({}))
    const locale = body.locale || 'ru'

    if (isNaN(courseId)) {
      return c.json({ error: 'Invalid course ID' }, 400)
    }

    // Validate locale
    const validLocales = ['ru', 'en']
    if (!validLocales.includes(locale)) {
      return c.json({ error: `locale must be one of: ${validLocales.join(', ')}` }, 400)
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

    if (!settings.allowStudentGeneration && !user.roles.includes('admin')) {
      return c.json({ error: 'Certificate generation is disabled for students' }, 403)
    }

    const studentId = await getStudentIdForUser(user)

    if (!studentId) {
      return c.json({ error: 'Student profile not found' }, 404)
    }

    // Check if certificate already exists
    const existingCert = await prisma.certificate.findUnique({
      where: {
        studentId_courseId: {
          studentId,
          courseId
        }
      }
    })

    if (existingCert) {
      // Reflect current profile name + course title, not the stored snapshot
      const [studentRecord, course] = await Promise.all([
        prisma.student.findUnique({
          where: { id: studentId },
          select: { firstName: true, lastName: true, email: true }
        }),
        prisma.course.findUnique({
          where: { id: courseId },
          select: { title: true }
        })
      ])
      return c.json({
        certificate: {
          id: existingCert.id,
          code: existingCert.code,
          courseId: existingCert.courseId,
          courseName: course?.title ?? existingCert.courseName,
          studentName: studentRecord ? getDisplayName(studentRecord) : existingCert.studentName,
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

    // Get course info
    const course = await prisma.course.findFirst({
      where: {
        id: courseId,
        tenantId: user.tenantId,
        isActive: true
      },
      select: { id: true, title: true }
    })

    if (!course) {
      return c.json({ error: 'Course not found' }, 404)
    }

    // Get student info
    const studentRecord = await prisma.student.findUnique({
      where: { id: studentId },
      select: { firstName: true, lastName: true, email: true }
    })

    if (!studentRecord) {
      return c.json({ error: 'Student not found' }, 404)
    }

    // Calculate progress
    const progress = await calculateCourseProgress(studentId, courseId)

    if (progress < settings.minProgressPercent) {
      return c.json({
        error: 'Insufficient progress',
        progress,
        minProgress: settings.minProgressPercent
      }, 403)
    }

    // Generate certificate (with race condition handling)
    const studentName = getDisplayName(studentRecord)

    const { certificate, alreadyExisted } = await createCertificateSafe({
      studentId,
      courseId,
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      schoolName: tenant.schoolName,
      progressPercent: progress,
      studentName,
      courseName: course.title,
      locale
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
      // Include settings for rendering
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
    console.error('[certificates/generate]', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// GET /data/:courseId - Get data needed to render certificate
student.get('/data/:courseId', async (c) => {
  try {
    const user = c.get('user')
    const courseId = parseInt(c.req.param('courseId'))

    if (isNaN(courseId)) {
      return c.json({ error: 'Invalid course ID' }, 400)
    }

    const studentId = await getStudentIdForUser(user)

    if (!studentId) {
      return c.json({ error: 'Student profile not found' }, 404)
    }

    // Get certificate if exists
    const certificate = await prisma.certificate.findUnique({
      where: {
        studentId_courseId: {
          studentId,
          courseId
        }
      }
    })

    // Get tenant with branding
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: {
        slug: true,
        schoolName: true,
        schoolLogo: true,
        metadata: true
      }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)
    const settings = getCertificateSettings(metadata)

    // Get course
    const course = await prisma.course.findFirst({
      where: { id: courseId, tenantId: user.tenantId }
    })

    if (!course) {
      return c.json({ error: 'Course not found' }, 404)
    }

    // Get student
    const studentRecord = await prisma.student.findUnique({
      where: { id: studentId }
    })

    if (!studentRecord) {
      return c.json({ error: 'Student not found' }, 404)
    }

    // Always use fresh data from related tables, certificate only stores code/date/progress
    return c.json({
      certificate: certificate ? {
        id: certificate.id,
        code: certificate.code,
        issuedAt: certificate.issuedAt.toISOString(),
        progressPercent: certificate.progressPercent,
        locale: certificate.locale
      } : null,
      data: {
        studentName: getDisplayName(studentRecord),
        courseName: course.title,
        schoolName: tenant.schoolName,
        schoolLogo: settings.customLogoUrl || tenant.schoolLogo,
        signatureType: settings.signatureType,
        signatureText: settings.signatureText,
        signatureImageUrl: settings.signatureImageUrl,
        illustrationUrl: settings.illustrationUrl
      }
    })
  } catch (error) {
    console.error('[certificates/data]', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

export default student
