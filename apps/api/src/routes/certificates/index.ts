import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { authMiddleware } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import { getDisplayName } from '../curriculum/utils'
import student from './student'
import admin from './admin'

type CertificatesContext = { Variables: { user: UserContext } }

const certificates = new Hono<CertificatesContext>()

// ============ PUBLIC ROUTES ============

// GET /verify/:code - Public certificate verification
certificates.get('/verify/:code', async (c) => {
  try {
    const code = c.req.param('code')

    if (!code) {
      return c.json({ error: 'Certificate code is required' }, 400)
    }

    const certificate = await prisma.certificate.findUnique({
      where: { code },
      include: {
        tenant: {
          select: {
            schoolName: true,
            schoolLogo: true
          }
        },
        student: {
          select: {
            firstName: true,
            lastName: true,
            email: true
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
      return c.json({ error: 'Certificate not found', valid: false }, 404)
    }

    // Always use fresh data from related tables
    return c.json({
      valid: true,
      certificate: {
        code: certificate.code,
        studentName: getDisplayName(certificate.student),
        courseName: certificate.course.title,
        issuedAt: certificate.issuedAt.toISOString(),
        progressPercent: certificate.progressPercent,
        schoolName: certificate.tenant.schoolName,
        schoolLogo: certificate.tenant.schoolLogo
      }
    })
  } catch (error) {
    console.error('[certificates/verify]', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// ============ AUTHENTICATED ROUTES ============

// All remaining routes require authentication
certificates.use('/*', authMiddleware)

// Mount sub-routers
certificates.route('/', student) // /my, /eligibility/:courseId, /generate/:courseId, /data/:courseId
certificates.route('/', admin)   // /settings, /issue, /course/:courseId, /student/:studentId, /:id, /:id/send

export default certificates
