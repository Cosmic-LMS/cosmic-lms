import {
  loadEnvFileForIntegration,
  checkDatabaseEnvironment,
  verifyDatabaseConnection,
  createTestApp,
  startTestServer,
  cleanupTestData,
} from './setup'
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, mock } from 'bun:test'
import { prisma } from '../../src/lib/prisma.js'
import authRoutes from '../../src/routes/auth'
import settingsRoutes from '../../src/routes/settings/index.js'
import { createAuthClient, type AuthResponse } from './helpers/index.js'
import { createTestUserData } from './helpers/test-factory.js'
import {
  emailCapture,
  createCaptureTransporter,
  setupTenantSmtp,
  clearTenantSmtp,
  TEST_SMTP_CONFIG,
  generateTestRecipient,
} from './helpers/email-helpers.js'

// Load environment
loadEnvFileForIntegration()

// Mock nodemailer before importing email modules
const mockTransporter = createCaptureTransporter()
mock.module('nodemailer', () => ({
  default: {
    createTransport: () => mockTransporter,
  },
}))

// Mock edition to force Community mode
mock.module('../../src/lib/edition', () => ({
  isCloudEditionActive: () => false,
  getEditionInfo: () => ({
    edition: 'community',
    version: '1.0.0',
    features: [],
    cloudModulePresent: false,
  }),
}))

let baseUrl: string
let server: any
let authClient: ReturnType<typeof createAuthClient>
let adminToken: string
let testTenantId: string

const registerAdmin = async (label: string) => {
  const userData = createTestUserData({ label })
  await authClient.registerUser(userData)
  return userData
}

const loginAndGetToken = async (email: string, password: string) => {
  const response = await authClient.loginUser({ email, password, type: 'staff' })
  expect(response.status).toBe(200)
  const data = (await response.json()) as AuthResponse
  return data.token as string
}

beforeAll(async () => {
  if (!checkDatabaseEnvironment()) {
    console.log('⏭️  Skipping integration tests - TEST_DATABASE_URL not configured')
    process.exit(0)
  }

  await verifyDatabaseConnection(prisma)
  await cleanupTestData(prisma)

  // Create test app
  const app = createTestApp([
    { path: '/auth', handler: authRoutes },
    { path: '/settings', handler: settingsRoutes },
  ])

  const result = startTestServer(app, 5005)
  baseUrl = result.baseUrl
  server = result.server

  authClient = createAuthClient(baseUrl)

  // Register admin user
  const adminUser = await registerAdmin('email-test-admin')

  // Get staff record and tenant ID
  const adminStaff = await prisma.staff.findFirst({
    where: { email: { startsWith: 'test@email-test-admin' } },
    select: { tenantId: true, email: true },
  })
  testTenantId = adminStaff!.tenantId

  // Give admin role
  await prisma.staff.update({
    where: {
      tenantId_email: {
        tenantId: testTenantId,
        email: adminStaff!.email,
      },
    },
    data: { roles: ['admin'] },
  })

  // Get token after role update
  adminToken = await loginAndGetToken(adminUser.email, adminUser.password)
})

afterEach(async () => {
  emailCapture.clear()
  await clearTenantSmtp(testTenantId)
})

afterAll(async () => {
  if (server) {
    server.stop()
    console.log('🛑 Test server stopped')
  }
  await cleanupTestData(prisma)
})

describe('Email Settings Integration Tests', () => {
  describe('GET /settings/smtp', () => {
    it('should return configured: false when SMTP not set', async () => {
      const response = await authClient.makeRequest('/settings/smtp', {
        method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` },
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.configured).toBe(false)
    })

    it('should return SMTP config without password when configured', async () => {
      await setupTenantSmtp(testTenantId, TEST_SMTP_CONFIG)

      const response = await authClient.makeRequest('/settings/smtp', {
        method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` },
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.configured).toBe(true)
      expect(data.smtp.host).toBe(TEST_SMTP_CONFIG.host)
      expect(data.smtp.port).toBe(TEST_SMTP_CONFIG.port)
      expect(data.smtp.user).toBe(TEST_SMTP_CONFIG.user)
      expect(data.smtp.from).toBe(TEST_SMTP_CONFIG.from)
      expect(data.smtp.password).toBeUndefined() // Should not expose password
    })

    it('should require authentication', async () => {
      const response = await authClient.makeRequest('/settings/smtp', {
        method: 'GET',
      })

      expect(response.status).toBe(401)
    })
  })

  describe('POST /settings/smtp', () => {
    it('should save valid SMTP configuration', async () => {
      const response = await authClient.makeRequest('/settings/smtp', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify(TEST_SMTP_CONFIG),
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.message).toContain('successfully')
      expect(data.smtp.host).toBe(TEST_SMTP_CONFIG.host)
    })

    it('should validate required fields', async () => {
      const response = await authClient.makeRequest('/settings/smtp', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          host: 'smtp.test.com',
          // Missing port, user, password, from
        }),
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('Missing required fields')
    })

    it('should validate email format for from address', async () => {
      const response = await authClient.makeRequest('/settings/smtp', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          ...TEST_SMTP_CONFIG,
          from: 'invalid-email',
        }),
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('Invalid from email')
    })

    it('should test SMTP connection before saving', async () => {
      // Mock verify to fail
      const originalVerify = mockTransporter.verify
      mockTransporter.verify = mock(async () => {
        throw new Error('Connection refused')
      })

      const response = await authClient.makeRequest('/settings/smtp', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify(TEST_SMTP_CONFIG),
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('SMTP connection failed')

      // Restore mock
      mockTransporter.verify = originalVerify
    })

    it('should encrypt password before storing', async () => {
      await authClient.makeRequest('/settings/smtp', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify(TEST_SMTP_CONFIG),
      })

      // Verify password is encrypted in database
      const tenant = await prisma.tenant.findUnique({
        where: { id: testTenantId },
        select: { metadata: true },
      })

      const metadata = tenant?.metadata as any
      expect(metadata.smtp.password).not.toBe(TEST_SMTP_CONFIG.password)
      expect(metadata.smtp.password).toContain(':') // Encrypted format: iv:authTag:data
    })

    it('should require authentication', async () => {
      const response = await authClient.makeRequest('/settings/smtp', {
        method: 'POST',
        body: JSON.stringify(TEST_SMTP_CONFIG),
      })

      expect(response.status).toBe(401)
    })
  })

  describe('DELETE /settings/smtp', () => {
    it('should remove SMTP configuration', async () => {
      await setupTenantSmtp(testTenantId, TEST_SMTP_CONFIG)

      const response = await authClient.makeRequest('/settings/smtp', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.message).toContain('deleted successfully')

      // Verify removed from database
      const getResponse = await authClient.makeRequest('/settings/smtp', {
        method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` },
      })
      const getData = await getResponse.json()
      expect(getData.configured).toBe(false)
    })

    it('should require authentication', async () => {
      const response = await authClient.makeRequest('/settings/smtp', {
        method: 'DELETE',
      })

      expect(response.status).toBe(401)
    })
  })

  describe('POST /settings/email/test', () => {
    beforeEach(async () => {
      await setupTenantSmtp(testTenantId, TEST_SMTP_CONFIG)
    })

    it('should send test email successfully', async () => {
      const testEmail = generateTestRecipient('test-send')

      const response = await authClient.makeRequest('/settings/email/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ testEmail }),
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.message).toContain('sent successfully')
      expect(data.sentTo).toBe(testEmail)

      // Verify email was captured
      const sentEmail = emailCapture.getLastEmail()
      expect(sentEmail).toBeDefined()
      expect(sentEmail!.to).toBe(testEmail)
      expect(sentEmail!.subject).toContain('Test')
    })

    it('should require testEmail field', async () => {
      const response = await authClient.makeRequest('/settings/email/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({}),
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('testEmail')
    })

    it('should validate email format', async () => {
      const response = await authClient.makeRequest('/settings/email/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ testEmail: 'not-an-email' }),
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('Invalid email')
    })

    it('should fail when SMTP not configured', async () => {
      await clearTenantSmtp(testTenantId)

      const response = await authClient.makeRequest('/settings/email/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ testEmail: 'test@example.com' }),
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('SMTP not configured')
    })

    it('should use correct locale from Accept-Language header', async () => {
      const testEmail = generateTestRecipient('locale-test')

      await authClient.makeRequest('/settings/email/test', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          'Accept-Language': 'ru-RU,ru;q=0.9',
        },
        body: JSON.stringify({ testEmail }),
      })

      const sentEmail = emailCapture.getLastEmail()
      expect(sentEmail!.subject).toContain('Тестовое') // Russian subject
    })

    it('should return error details when email fails to send', async () => {
      const originalSendMail = mockTransporter.sendMail
      mockTransporter.sendMail = mock(async () => {
        throw new Error('Mailbox not found')
      })

      const response = await authClient.makeRequest('/settings/email/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ testEmail: 'test@example.com' }),
      })

      expect(response.status).toBe(500)
      const data = await response.json()
      expect(data.error).toContain('Failed to send')

      // Restore mock
      mockTransporter.sendMail = originalSendMail
    })

    it('should require authentication', async () => {
      const response = await authClient.makeRequest('/settings/email/test', {
        method: 'POST',
        body: JSON.stringify({ testEmail: 'test@example.com' }),
      })

      expect(response.status).toBe(401)
    })
  })
})
