import { mock } from 'bun:test'

export interface MockTransporter {
  sendMail: ReturnType<typeof mock>
  verify: ReturnType<typeof mock>
  close: ReturnType<typeof mock>
}

export interface MockMailerResult {
  messageId: string
  accepted: string[]
  rejected: string[]
}

/**
 * Create a mock nodemailer transporter
 */
export function createMockTransporter(options: {
  sendMailResult?: Partial<MockMailerResult>
  sendMailError?: Error
  verifyResult?: boolean
  verifyError?: Error
} = {}): MockTransporter {
  const defaultResult: MockMailerResult = {
    messageId: '<test-message-id@localhost>',
    accepted: ['test@example.com'],
    rejected: [],
  }

  const sendMail = mock(async () => {
    if (options.sendMailError) {
      throw options.sendMailError
    }
    return { ...defaultResult, ...options.sendMailResult }
  })

  const verify = mock(async () => {
    if (options.verifyError) {
      throw options.verifyError
    }
    return options.verifyResult ?? true
  })

  const close = mock(() => {})

  return { sendMail, verify, close }
}

/**
 * Create mock for email sending failure scenarios
 */
export function createFailingTransporter(errorMessage = 'SMTP connection failed'): MockTransporter {
  return createMockTransporter({
    sendMailError: new Error(errorMessage),
  })
}

/**
 * Create mock for transient failures (succeed after retries)
 */
export function createRetryTransporter(failCount: number): MockTransporter {
  let attempts = 0
  const transporter = createMockTransporter()

  transporter.sendMail = mock(async () => {
    attempts++
    if (attempts <= failCount) {
      throw new Error('Temporary failure')
    }
    return {
      messageId: '<test-message-id@localhost>',
      accepted: ['test@example.com'],
      rejected: [],
    }
  })

  return transporter
}

// Test SMTP configurations
export const TEST_SMTP_CONFIG = {
  host: 'smtp.test.com',
  port: 587,
  secure: false,
  user: 'test@test.com',
  password: 'test-password',
  from: 'noreply@test.com',
}

export const TEST_SMTP_CONFIG_SECURE = {
  ...TEST_SMTP_CONFIG,
  port: 465,
  secure: true,
}

// Test email addresses
export const TEST_EMAIL_RECIPIENT = 'recipient@example.com'
export const TEST_EMAIL_FROM = 'sender@example.com'
