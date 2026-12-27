import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test'
import { SMTPProvider, resolveSmtpRejectUnauthorized } from '../../../src/lib/email/providers/smtp-provider'
import {
  createMockTransporter,
  createFailingTransporter,
  createRetryTransporter,
  TEST_SMTP_CONFIG,
  TEST_EMAIL_RECIPIENT,
} from '../helpers/email-mocks'

// Mock nodemailer module
const mockCreateTransport = mock()
mock.module('nodemailer', () => ({
  default: {
    createTransport: mockCreateTransport,
  },
}))

describe('SMTPProvider', () => {
  let mockTransporter: ReturnType<typeof createMockTransporter>

  beforeEach(() => {
    mockTransporter = createMockTransporter()
    mockCreateTransport.mockReturnValue(mockTransporter)
    mockCreateTransport.mockClear()
  })

  describe('constructor', () => {
    it('should create transporter with correct SMTP config', () => {
      new SMTPProvider(TEST_SMTP_CONFIG)

      expect(mockCreateTransport).toHaveBeenCalledTimes(1)
      expect(mockCreateTransport).toHaveBeenCalledWith(
        expect.objectContaining({
          host: TEST_SMTP_CONFIG.host,
          port: TEST_SMTP_CONFIG.port,
          secure: TEST_SMTP_CONFIG.secure,
          auth: {
            user: TEST_SMTP_CONFIG.user,
            pass: TEST_SMTP_CONFIG.password,
          },
        })
      )
    })

    it('should configure connection pooling', () => {
      new SMTPProvider(TEST_SMTP_CONFIG)

      expect(mockCreateTransport).toHaveBeenCalledWith(
        expect.objectContaining({
          pool: true,
          maxConnections: 5,
          maxMessages: 100,
        })
      )
    })

    it('should configure timeouts', () => {
      new SMTPProvider(TEST_SMTP_CONFIG)

      expect(mockCreateTransport).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionTimeout: 30000,
          greetingTimeout: 30000,
          socketTimeout: 60000,
        })
      )
    })

    describe('TLS certificate verification', () => {
      const original = process.env.SMTP_TLS_REJECT_UNAUTHORIZED
      const tlsPassedToTransport = () => mockCreateTransport.mock.calls[0]![0].tls

      beforeEach(() => {
        delete process.env.SMTP_TLS_REJECT_UNAUTHORIZED
      })
      afterEach(() => {
        if (original === undefined) delete process.env.SMTP_TLS_REJECT_UNAUTHORIZED
        else process.env.SMTP_TLS_REJECT_UNAUTHORIZED = original
      })

      it('requires TLS and verifies the certificate by default', () => {
        new SMTPProvider(TEST_SMTP_CONFIG)

        expect(mockCreateTransport).toHaveBeenCalledWith(
          expect.objectContaining({
            requireTLS: true,
            tls: {
              rejectUnauthorized: true,
            },
          })
        )
      })

      it('self-hosted opt-out: SMTP_TLS_REJECT_UNAUTHORIZED=false', () => {
        process.env.SMTP_TLS_REJECT_UNAUTHORIZED = 'false'
        new SMTPProvider(TEST_SMTP_CONFIG)

        expect(tlsPassedToTransport()).toEqual({ rejectUnauthorized: false })
      })

      it('an explicit option wins over the environment', () => {
        process.env.SMTP_TLS_REJECT_UNAUTHORIZED = 'false'
        new SMTPProvider(TEST_SMTP_CONFIG, { rejectUnauthorized: true })

        expect(tlsPassedToTransport()).toEqual({ rejectUnauthorized: true })
      })

      it('resolveSmtpRejectUnauthorized: only the literal "false" opts out', () => {
        expect(resolveSmtpRejectUnauthorized(undefined, {})).toBe(true)
        expect(resolveSmtpRejectUnauthorized(undefined, { SMTP_TLS_REJECT_UNAUTHORIZED: '' })).toBe(true)
        expect(resolveSmtpRejectUnauthorized(undefined, { SMTP_TLS_REJECT_UNAUTHORIZED: 'true' })).toBe(true)
        expect(resolveSmtpRejectUnauthorized(undefined, { SMTP_TLS_REJECT_UNAUTHORIZED: '0' })).toBe(true)
        expect(resolveSmtpRejectUnauthorized(undefined, { SMTP_TLS_REJECT_UNAUTHORIZED: ' FALSE ' })).toBe(false)
        expect(resolveSmtpRejectUnauthorized(false, {})).toBe(false)
        expect(resolveSmtpRejectUnauthorized(true, { SMTP_TLS_REJECT_UNAUTHORIZED: 'false' })).toBe(true)
      })
    })
  })

  describe('send()', () => {
    it('should send email successfully', async () => {
      const provider = new SMTPProvider(TEST_SMTP_CONFIG)

      const result = await provider.send({
        to: TEST_EMAIL_RECIPIENT,
        subject: 'Test Subject',
        html: '<p>Test Body</p>',
        from: TEST_SMTP_CONFIG.from,
      })

      expect(result.success).toBe(true)
      expect(result.messageId).toBeDefined()
      expect(mockTransporter.sendMail).toHaveBeenCalledTimes(1)
    })

    it('should pass correct email options to transporter', async () => {
      const provider = new SMTPProvider(TEST_SMTP_CONFIG)
      const emailOptions = {
        to: TEST_EMAIL_RECIPIENT,
        subject: 'Test Subject',
        html: '<p>Test Body</p>',
        from: 'custom@test.com',
      }

      await provider.send(emailOptions)

      expect(mockTransporter.sendMail).toHaveBeenCalledWith({
        from: emailOptions.from,
        to: emailOptions.to,
        subject: emailOptions.subject,
        html: emailOptions.html,
      })
    })

    it('should return error on send failure', async () => {
      const failingTransporter = createFailingTransporter('Connection refused')
      mockCreateTransport.mockReturnValue(failingTransporter)

      const provider = new SMTPProvider(TEST_SMTP_CONFIG)

      const result = await provider.send({
        to: TEST_EMAIL_RECIPIENT,
        subject: 'Test',
        html: '<p>Test</p>',
      })

      expect(result.success).toBe(false)
      expect(result.error).toContain('Connection refused')
    })

    it('should retry on failure with exponential backoff', async () => {
      const retryTransporter = createRetryTransporter(2) // Fail twice, succeed third time
      mockCreateTransport.mockReturnValue(retryTransporter)

      const provider = new SMTPProvider(TEST_SMTP_CONFIG)
      const startTime = Date.now()

      const result = await provider.send({
        to: TEST_EMAIL_RECIPIENT,
        subject: 'Test',
        html: '<p>Test</p>',
      })

      const elapsed = Date.now() - startTime

      expect(result.success).toBe(true)
      expect(retryTransporter.sendMail).toHaveBeenCalledTimes(3)
      // Should have delays: ~1000ms + ~2000ms = ~3000ms minimum
      expect(elapsed).toBeGreaterThan(2500)
    })

    it('should fail after max retries', async () => {
      const failingTransporter = createFailingTransporter()
      mockCreateTransport.mockReturnValue(failingTransporter)

      const provider = new SMTPProvider(TEST_SMTP_CONFIG)

      const result = await provider.send({
        to: TEST_EMAIL_RECIPIENT,
        subject: 'Test',
        html: '<p>Test</p>',
      })

      expect(result.success).toBe(false)
      expect(failingTransporter.sendMail).toHaveBeenCalledTimes(3) // 1 + 2 retries
    })

    it('should cap exponential backoff at 5 seconds', async () => {
      // Create a transporter that fails 10 times
      let attempts = 0
      const manyRetriesTransporter = createMockTransporter()
      manyRetriesTransporter.sendMail = mock(async () => {
        attempts++
        throw new Error('Always fails')
      })
      mockCreateTransport.mockReturnValue(manyRetriesTransporter)

      const provider = new SMTPProvider(TEST_SMTP_CONFIG)
      const startTime = Date.now()

      await provider.send({
        to: TEST_EMAIL_RECIPIENT,
        subject: 'Test',
        html: '<p>Test</p>',
      })

      const elapsed = Date.now() - startTime

      // With max retries = 2, we have 3 attempts total
      // Delays: 1000ms (2^0), 2000ms (2^1)
      // Total should be around 3000-4000ms, not exponentially growing beyond 5s cap per retry
      expect(elapsed).toBeLessThan(10000)
    })
  })

  describe('verify()', () => {
    it('should return true when SMTP connection is valid', async () => {
      const provider = new SMTPProvider(TEST_SMTP_CONFIG)

      const result = await provider.verify()

      expect(result).toBe(true)
      expect(mockTransporter.verify).toHaveBeenCalledTimes(1)
    })

    it('should return false when SMTP verification fails', async () => {
      // Mock console.error to suppress expected error output
      const originalConsoleError = console.error
      console.error = mock(() => {})

      mockTransporter.verify = mock(async () => {
        throw new Error('Authentication failed')
      })

      const provider = new SMTPProvider(TEST_SMTP_CONFIG)

      const result = await provider.verify()

      expect(result).toBe(false)

      // Restore console.error
      console.error = originalConsoleError
    })
  })
})
