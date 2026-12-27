import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { requireAdmin } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import { sanitizeString } from '../../lib/validation'
import { parseTenantMetadata, updateTenantMetadata } from '../../lib/metadata'
import { encrypt } from '../../lib/encryption'
import { env } from '../../config/env'
import { isCloudEditionActive } from '../../lib/edition'
import { validateBody, TestEmailSchema } from '../../lib/validation'

type SettingsContext = { Variables: { user: UserContext } }

const email = new Hono<SettingsContext>()

// Get SMTP configuration
email.get('/smtp', requireAdmin, async (c) => {
  try {
    // Only available for Community Edition
    if (isCloudEditionActive()) {
      return c.json({ error: 'SMTP configuration is not available in Cloud Edition' }, 400)
    }

    const user = c.get('user')

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)

    if (!metadata.smtp) {
      return c.json({ configured: false })
    }

    // Return SMTP config without password
    return c.json({
      configured: true,
      smtp: {
        host: metadata.smtp.host,
        port: metadata.smtp.port,
        secure: metadata.smtp.secure,
        user: metadata.smtp.user,
        from: metadata.smtp.from,
      }
    })
  } catch (error) {
    console.error('Error fetching SMTP config:', error)
    return c.json({ error: 'Failed to fetch SMTP configuration' }, 500)
  }
})

// Update SMTP configuration
email.post('/smtp', requireAdmin, async (c) => {
  try {
    // Only available for Community Edition
    if (isCloudEditionActive()) {
      return c.json({ error: 'SMTP configuration is not available in Cloud Edition' }, 400)
    }

    if (!env.ENCRYPTION_KEY) {
      return c.json({ error: 'ENCRYPTION_KEY not configured on server' }, 500)
    }

    const user = c.get('user')
    const body = await c.req.json()
    const { host, port, secure, user: smtpUser, password, from } = body

    // Validate required fields
    if (!host || !port || !smtpUser || !password || !from) {
      return c.json({
        error: 'Missing required fields: host, port, user, password, from'
      }, 400)
    }

    // Validate email format for 'from'
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(from)) {
      return c.json({ error: 'Invalid from email address' }, 400)
    }

    // Test SMTP connection before saving
    try {
      const { SMTPProvider } = await import('../../lib/email/providers/smtp-provider.js')
      const testProvider = new SMTPProvider({
        host: sanitizeString(host, 255),
        port: parseInt(port),
        secure: Boolean(secure),
        user: sanitizeString(smtpUser, 255),
        password: password, // Use plain password for verification
        from: sanitizeString(from, 255),
      })

      const isValid = await testProvider.verify()
      if (!isValid) {
        return c.json({
          error: 'SMTP connection failed. Please check your credentials and server settings.'
        }, 400)
      }
    } catch (error) {
      console.error('SMTP verification error:', error)
      return c.json({
        error: `SMTP connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      }, 400)
    }

    // Encrypt password
    const encryptedPassword = encrypt(password, env.ENCRYPTION_KEY)

    // Update tenant metadata
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          smtp: {
            host: sanitizeString(host, 255),
            port: parseInt(port),
            secure: Boolean(secure),
            user: sanitizeString(smtpUser, 255),
            password: encryptedPassword,
            from: sanitizeString(from, 255),
          }
        })
      }
    })

    return c.json({
      message: 'SMTP configuration saved successfully',
      smtp: {
        host,
        port: parseInt(port),
        secure: Boolean(secure),
        user: smtpUser,
        from,
      }
    })
  } catch (error) {
    console.error('Error updating SMTP config:', error)
    return c.json({ error: 'Failed to update SMTP configuration' }, 500)
  }
})

// Test email configuration (works for both Cloud and Community)
email.post('/email/test', requireAdmin, async (c) => {
  try {
    const user = c.get('user')

    // Validate request body with Zod
    const validation = await validateBody(c, TestEmailSchema)
    if (!validation.success) {
      return validation.response
    }

    const { testEmail } = validation.data

    // For Community Edition, check if SMTP is configured
    if (!isCloudEditionActive()) {
      const tenant = await prisma.tenant.findUnique({
        where: { id: user.tenantId },
        select: { metadata: true }
      })

      if (!tenant) {
        return c.json({ error: 'Tenant not found' }, 404)
      }

      const metadata = parseTenantMetadata(tenant.metadata)

      if (!metadata.smtp) {
        return c.json({ error: 'SMTP not configured. Please configure SMTP settings first.' }, 400)
      }
    }

    // Import dynamically to avoid circular dependency
    const { getEmailService } = await import('../../lib/email/index.js')
    const emailService = getEmailService(user.tenantId)

    // Get locale from Accept-Language header
    const acceptLanguage = c.req.header('accept-language') || 'en'
    const locale = acceptLanguage.startsWith('ru') ? 'ru' : 'en'

    // Send test email
    const result = await emailService.sendTestEmail(testEmail, locale)

    if (result.success) {
      return c.json({
        message: 'Test email sent successfully',
        sentTo: testEmail
      })
    } else {
      return c.json({
        error: 'Failed to send test email. Please check your email configuration.',
        details: result.error
      }, 500)
    }
  } catch (error) {
    console.error('Error testing email:', error)
    return c.json({
      error: 'Failed to send test email',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, 500)
  }
})

// Delete SMTP configuration
email.delete('/smtp', requireAdmin, async (c) => {
  try {
    // Only available for Community Edition
    if (isCloudEditionActive()) {
      return c.json({ error: 'SMTP configuration is not available in Cloud Edition' }, 400)
    }

    const user = c.get('user')

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    // Remove SMTP from metadata
    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          smtp: undefined
        })
      }
    })

    return c.json({ message: 'SMTP configuration deleted successfully' })
  } catch (error) {
    console.error('Error deleting SMTP config:', error)
    return c.json({ error: 'Failed to delete SMTP configuration' }, 500)
  }
})

export default email
