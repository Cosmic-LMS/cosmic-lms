import { mock } from 'bun:test'
import { prisma } from '../../../src/lib/prisma'
import { encrypt } from '../../../src/lib/encryption'
import { env } from '../../../src/config/env'

export interface MockSentEmail {
  to: string
  from: string
  subject: string
  html: string
  timestamp: Date
}

/**
 * In-memory store for capturing sent emails during tests
 */
export const emailCapture = {
  emails: [] as MockSentEmail[],

  add(email: MockSentEmail) {
    this.emails.push(email)
  },

  clear() {
    this.emails = []
  },

  getLastEmail(): MockSentEmail | undefined {
    return this.emails[this.emails.length - 1]
  },

  getEmailsTo(recipient: string): MockSentEmail[] {
    return this.emails.filter((e) => e.to === recipient)
  },

  findBySubject(subjectContains: string): MockSentEmail | undefined {
    return this.emails.find((e) => e.subject.includes(subjectContains))
  },
}

/**
 * Create mock nodemailer that captures emails
 */
export function createCaptureTransporter() {
  return {
    sendMail: mock(async (options: any) => {
      emailCapture.add({
        to: options.to,
        from: options.from,
        subject: options.subject,
        html: options.html,
        timestamp: new Date(),
      })
      return { messageId: `<captured-${Date.now()}@test>` }
    }),
    verify: mock(async () => true),
    close: mock(() => {}),
  }
}

/**
 * Configure SMTP settings for a tenant in database
 */
export async function setupTenantSmtp(
  tenantId: string,
  smtpConfig: {
    host: string
    port: number
    secure: boolean
    user: string
    password: string
    from: string
  }
): Promise<void> {
  if (!env.ENCRYPTION_KEY) {
    throw new Error('ENCRYPTION_KEY required for SMTP setup')
  }

  const encryptedPassword = encrypt(smtpConfig.password, env.ENCRYPTION_KEY)

  await prisma.tenant.update({
    where: { id: tenantId },
    data: {
      metadata: {
        smtp: {
          ...smtpConfig,
          password: encryptedPassword,
        },
      },
    },
  })
}

/**
 * Remove SMTP configuration from tenant
 */
export async function clearTenantSmtp(tenantId: string): Promise<void> {
  await prisma.tenant.update({
    where: { id: tenantId },
    data: {
      metadata: {},
    },
  })
}

/**
 * Test SMTP configuration
 */
export const TEST_SMTP_CONFIG = {
  host: 'smtp.test.local',
  port: 587,
  secure: false,
  user: 'testuser@test.local',
  password: 'testpassword',
  from: 'noreply@test.local',
}

/**
 * Generate unique test email
 */
export const generateTestRecipient = (label: string) =>
  `test-recipient-${label}-${Date.now()}@example.com`
