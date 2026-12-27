import path from 'path'
import { prisma } from '../prisma'
import { isCloudEditionActive } from '../edition'
import { SMTPProvider } from './providers'
import type { EmailProvider } from './providers'
import { renderEmailVerification, renderPasswordReset, renderPasswordSetup, renderEnrollment, renderTestEmail, renderCertificateEmail } from './templates'
import type { EmailAttachment } from './providers/types'
import { getEmailTranslations } from './i18n'
import type { EmailLocale } from './i18n'
import { parseTenantMetadata } from '../metadata'
import { decrypt } from '../encryption'
import { env } from '../../config/env'
import { paths } from '../paths'

export class EmailService {
  private provider: EmailProvider | null = null
  private tenantId: string

  constructor(tenantId: string) {
    this.tenantId = tenantId
  }

  /**
   * Initialize email provider (cloud EMAIL_DRIVER for Cloud, tenant SMTP for Community)
   */
  private async initProvider(): Promise<EmailProvider | null> {
    if (this.provider) {
      return this.provider
    }

    // Cloud Edition: region-wide provider from the cloud submodule, chosen by
    // EMAIL_DRIVER (ses | smtp)
    if (isCloudEditionActive()) {
      try {
        const cloudEmailPath = path.join(paths.CLOUD_EMAIL, 'index.js')
        const cloudEmail = await import(cloudEmailPath)
        if (!env.cloud) {
          console.error('Cloud configuration missing for email provider')
          return null
        }
        this.provider =
          typeof cloudEmail.createCloudEmailProvider === 'function'
            ? cloudEmail.createCloudEmailProvider(env.cloud)
            : new cloudEmail.SESProvider(env.cloud)
        return this.provider
      } catch (error) {
        console.error('Failed to initialize cloud email provider:', error)
        return null
      }
    }

    // Community Edition: Use SMTP from tenant metadata
    const tenant = await prisma.tenant.findUnique({
      where: { id: this.tenantId },
      select: { metadata: true },
    })

    if (!tenant) {
      console.error('Tenant not found:', this.tenantId)
      return null
    }

    const metadata = parseTenantMetadata(tenant.metadata)

    if (!metadata.smtp) {
      console.warn('SMTP not configured for tenant:', this.tenantId)
      return null
    }

    // Decrypt SMTP password
    if (!env.ENCRYPTION_KEY) {
      console.error('ENCRYPTION_KEY not set, cannot decrypt SMTP password')
      return null
    }

    try {
      const decryptedPassword = decrypt(metadata.smtp.password, env.ENCRYPTION_KEY)

      this.provider = new SMTPProvider({
        ...metadata.smtp,
        password: decryptedPassword,
      })

      return this.provider
    } catch (error) {
      console.error('Failed to initialize SMTP provider:', error)
      return null
    }
  }

  /**
   * Send email verification to user
   */
  async sendEmailVerification(
    email: string,
    token: string,
    locale: EmailLocale = 'en'
  ): Promise<boolean> {
    const provider = await this.initProvider()
    if (!provider) {
      return false
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: this.tenantId },
      select: { schoolName: true },
    })

    const t = getEmailTranslations(locale)
    const verifyUrl = `${env.APP_URL}/verify-email?token=${token}`

    const html = await renderEmailVerification({
      verifyUrl,
      schoolName: tenant?.schoolName || 'CosmicLMS',
      t,
    })

    const result = await provider.send({
      to: email,
      subject: t.verification.subject,
      html,
      from: await this.getFromAddress(),
    })

    return result.success
  }

  /**
   * Send password reset email
   */
  async sendPasswordReset(
    email: string,
    token: string,
    locale: EmailLocale = 'en'
  ): Promise<boolean> {
    const provider = await this.initProvider()
    if (!provider) {
      return false
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: this.tenantId },
      select: { schoolName: true },
    })

    const t = getEmailTranslations(locale)
    const resetUrl = `${env.APP_URL}/reset-password?token=${token}`

    const html = await renderPasswordReset({
      resetUrl,
      schoolName: tenant?.schoolName || 'CosmicLMS',
      t,
    })

    const result = await provider.send({
      to: email,
      subject: t.passwordReset.subject,
      html,
      from: await this.getFromAddress(),
    })

    return result.success
  }

  /**
   * Send password setup email (for migrated users without password)
   */
  async sendPasswordSetup(
    email: string,
    token: string,
    locale: EmailLocale = 'en'
  ): Promise<boolean> {
    const provider = await this.initProvider()
    if (!provider) {
      return false
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: this.tenantId },
      select: { schoolName: true },
    })

    const t = getEmailTranslations(locale)
    const setupUrl = `${env.APP_URL}/reset-password?token=${token}`

    const html = await renderPasswordSetup({
      setupUrl,
      schoolName: tenant?.schoolName || 'CosmicLMS',
      t,
    })

    const result = await provider.send({
      to: email,
      subject: t.passwordSetup.subject,
      html,
      from: await this.getFromAddress(),
    })

    return result.success
  }

  /**
   * Send enrollment confirmation email
   */
  async sendEnrollmentNotification(
    email: string,
    courseTitle: string,
    locale: EmailLocale = 'en'
  ): Promise<boolean> {
    const provider = await this.initProvider()
    if (!provider) {
      return false
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: this.tenantId },
      select: { schoolName: true },
    })

    const t = getEmailTranslations(locale)
    const courseUrl = `${env.APP_URL}/dashboard`

    const html = await renderEnrollment({
      courseTitle,
      courseUrl,
      schoolName: tenant?.schoolName || 'CosmicLMS',
      t,
    })

    const result = await provider.send({
      to: email,
      subject: t.enrollment.subject,
      html,
      from: await this.getFromAddress(),
    })

    return result.success
  }

  /**
   * Send test email to verify email configuration
   */
  async sendTestEmail(
    email: string,
    locale: EmailLocale = 'en'
  ): Promise<{ success: boolean; error?: string }> {
    const provider = await this.initProvider()
    if (!provider) {
      return { success: false, error: 'Email provider not configured' }
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: this.tenantId },
      select: { schoolName: true },
    })

    const t = getEmailTranslations(locale)

    const html = await renderTestEmail({
      schoolName: tenant?.schoolName || 'CosmicLMS',
      t,
    })

    const result = await provider.send({
      to: email,
      subject: t.test.subject,
      html,
      from: await this.getFromAddress(),
    })

    return result
  }

  /**
   * Send a plain custom HTML email through the tenant email provider.
   * Intended for plugin-level notifications that do not need core templates.
   */
  async sendRawEmail(data: {
    to: string
    subject: string
    html: string
  }): Promise<{ success: boolean; error?: string }> {
    const provider = await this.initProvider()
    if (!provider) {
      return { success: false, error: 'Email provider not configured' }
    }

    return provider.send({
      to: data.to,
      subject: data.subject,
      html: data.html,
      from: await this.getFromAddress(),
    })
  }

  /**
   * Send certificate email with PDF attachment
   */
  async sendCertificate(
    email: string,
    data: {
      studentName: string
      courseName: string
      certificateCode: string
      pdfBuffer: Buffer
    },
    locale: EmailLocale = 'en'
  ): Promise<{ success: boolean; error?: string }> {
    const provider = await this.initProvider()
    if (!provider) {
      return { success: false, error: 'Email provider not configured' }
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: this.tenantId },
      select: { schoolName: true },
    })

    const t = getEmailTranslations(locale)
    const verifyUrl = `${env.APP_URL}/certificates/${data.certificateCode}`

    const html = await renderCertificateEmail({
      studentName: data.studentName,
      courseName: data.courseName,
      certificateCode: data.certificateCode,
      verifyUrl,
      schoolName: tenant?.schoolName || 'CosmicLMS',
      t,
    })

    const attachments: EmailAttachment[] = [
      {
        filename: `certificate-${data.certificateCode}.pdf`,
        content: data.pdfBuffer,
        contentType: 'application/pdf',
      },
    ]

    const result = await provider.send({
      to: email,
      subject: t.certificate.subject,
      html,
      from: await this.getFromAddress(),
      attachments,
    })

    return result
  }

  /**
   * Get FROM email address based on edition
   */
  private async getFromAddress(): Promise<string> {
    if (isCloudEditionActive() && env.cloud) {
      return env.cloud.SES_FROM_EMAIL
    }

    // For Community, get from address from SMTP config
    const tenant = await prisma.tenant.findUnique({
      where: { id: this.tenantId },
      select: { metadata: true },
    })

    if (!tenant) {
      return 'noreply@cosmic-lms.app' // fallback
    }

    const metadata = parseTenantMetadata(tenant.metadata)

    if (!metadata.smtp?.from) {
      return 'noreply@cosmic-lms.app' // fallback
    }

    return metadata.smtp.from
  }
}

/**
 * Get EmailService instance for a tenant
 */
export function getEmailService(tenantId: string): EmailService {
  return new EmailService(tenantId)
}
