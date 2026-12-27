import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { isCloudEditionActive } from '../../lib/edition'
import { rateLimit } from '../../middleware/rateLimit'
import {
  handleAuthError,
  normalizeEmail,
  getDefaultTenantId,
  type AuthContext
} from './_helpers'

const checkEmail = new Hono<AuthContext>()

// Rate limit: 10 requests per minute per IP (prevent user enumeration)
const checkEmailRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  messageKey: 'auth',
}, 'check-email')

/**
 * Check if a student with the given email exists
 * Used for auth flow to determine login vs registration
 * Rate limited to prevent user enumeration attacks
 */
checkEmail.post('/check-email', checkEmailRateLimit, async (c) => {
  try {
    const body = await c.req.json()
    const { email } = body

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return c.json({ error: 'Invalid email' }, 400)
    }

    const normalizedEmail = normalizeEmail(email)

    let exists = false

    if (isCloudEditionActive()) {
      // Cloud Edition: search across all tenants
      const student = await prisma.student.findFirst({
        where: { email: normalizedEmail },
        select: { id: true }
      })
      exists = student !== null
    } else {
      // Community Edition: search in default tenant
      const tenantId = await getDefaultTenantId()
      const student = await prisma.student.findUnique({
        where: { tenantId_email: { tenantId, email: normalizedEmail } },
        select: { id: true }
      })
      exists = student !== null
    }

    return c.json({ exists, email: normalizedEmail })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

export default checkEmail
