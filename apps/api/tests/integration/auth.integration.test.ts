import { loadEnvFileForIntegration, checkDatabaseEnvironment, verifyDatabaseConnection, createTestApp, startTestServer, cleanupTestData } from './setup'
import { describe, it, expect, beforeAll, afterEach, afterAll } from 'bun:test'
import { prisma } from '../../src/lib/prisma.js'
import authRoutes from '../../src/routes/auth'
import { createAuthClient, expectAuthSuccess, type AuthResponse } from './helpers/index.js'
import { INVALID_EMAIL, SHORT_PASSWORD, WRONG_PASSWORD, INVALID_ROLE } from './helpers/test-data.js'
import { createTestUserData, generateTestEmail } from './helpers/test-factory.js'

// Load environment and verify requirements
loadEnvFileForIntegration()

let baseUrl: string
let server: any
let authClient: ReturnType<typeof createAuthClient>

const registerUser = async (label: string, overrides: Parameters<typeof createTestUserData>[0] = {}) => {
  const userData = createTestUserData({ label, ...overrides })
  await authClient.registerUser(userData)
  return userData
}

beforeAll(async () => {
  // Verify TEST_DATABASE_URL is set
  if (!checkDatabaseEnvironment()) {
    console.log('⏭️  Skipping integration tests - TEST_DATABASE_URL not configured')
    process.exit(0)
  }

  // Verify database connection
  await verifyDatabaseConnection(prisma)

  // Ensure test data is clean before starting
  await cleanupTestData(prisma)

  // Create test app with auth routes
  const app = createTestApp([{ path: '/auth', handler: authRoutes }])

  // Start test server
  const result = startTestServer(app, 5002)
  baseUrl = result.baseUrl
  server = result.server

  // Create auth client
  authClient = createAuthClient(baseUrl)
})

const loginAndGetToken = async (email: string, password: string) => {
  const response = await authClient.loginUser({ email, password, type: 'staff' })
  expect(response.status).toBe(200)
  const data = await response.json() as AuthResponse
  expect(data.token).toBeDefined()
  return data.token as string
}

const createAdminToken = async () => {
  const adminUser = await registerUser('admin-user')

  // Get default tenant
  const tenant = await prisma.tenant.findUnique({ where: { slug: 'default' } })
  if (!tenant) throw new Error('Default tenant not found')

  await prisma.staff.update({
    where: {
      tenantId_email: {
        tenantId: tenant.id,
        email: adminUser.email
      }
    },
    data: { roles: ['admin'] }
  })

  return loginAndGetToken(adminUser.email, adminUser.password)
}

afterAll(async () => {
  // Stop test server
  if (server) {
    server.stop()
    console.log('🛑 Test server stopped')
  }
})

afterEach(async () => {
  // Clean up test data
  await cleanupTestData(prisma)
})

describe('Auth API Integration Tests', () => {

  describe('POST /auth/staff/register', () => {
    it('should register a new staff successfully', async () => {
      const userData = createTestUserData({ label: 'register-success' })
      const response = await authClient.registerUser(userData)

      expect(response.status).toBe(201)
      const data = await response.json() as AuthResponse

      expectAuthSuccess(data, userData.email)
      expect(data.user.firstName).toBe(userData.firstName)
      expect(data.user.lastName).toBe(userData.lastName)
    })

    it('should reject duplicate email', async () => {
      const userData = createTestUserData({ label: 'duplicate-user' })
      await authClient.registerUser(userData)

      const response = await authClient.registerUser({
        email: userData.email,
        password: userData.password
      })

      expect(response.status).toBe(409)
      const data = await response.json() as AuthResponse
      expect(data.error).toContain('already exists')
    })

    it('should reject invalid email format', async () => {
      const response = await authClient.registerUser({
        email: INVALID_EMAIL,
        password: createTestUserData({ label: 'invalid-email' }).password
      })

      expect(response.status).toBe(400)
      const data = await response.json() as AuthResponse
      expect(data.error).toContain('email')
    })

    it('should reject weak password', async () => {
      const weakUser = createTestUserData({ label: 'weak-password', password: SHORT_PASSWORD })
      const response = await authClient.registerUser({
        email: weakUser.email,
        password: weakUser.password
      })

      expect(response.status).toBe(400)
      const data = await response.json() as AuthResponse
      expect(data.error).toContain('at least 10 characters')
    })

    it('should handle missing required fields', async () => {
      const missingFieldsEmail = generateTestEmail('missing-fields')
      const response = await authClient.makeRequest('/auth/staff/register', {
        method: 'POST',
        body: JSON.stringify({
          email: missingFieldsEmail
        })
      })

      expect(response.status).toBe(400)
      const data = await response.json() as AuthResponse
      expect(data.error?.toLowerCase()).toContain('required')
    })
  })

  describe('POST /auth/login', () => {
    it('should login staff with valid credentials', async () => {
      const user = await registerUser('login-valid')

      const response = await authClient.loginUser({ email: user.email, password: user.password, type: 'staff' })

      expect(response.status).toBe(200)
      const data = await response.json() as AuthResponse

      expectAuthSuccess(data, user.email)
    })

    it('should sign staff in from the learner tab only with staffFallback', async () => {
      const user = await registerUser('login-fallback')
      const credentials = { email: user.email, password: user.password, type: 'student' as const }

      const strict = await authClient.loginUser(credentials)
      expect(strict.status).toBe(401)

      const response = await authClient.loginUser({ ...credentials, staffFallback: true })
      expect(response.status).toBe(200)
      const data = await response.json() as AuthResponse
      expectAuthSuccess(data, user.email)

      const wrong = await authClient.loginUser({ ...credentials, password: WRONG_PASSWORD, staffFallback: true })
      expect(wrong.status).toBe(401)
    })

    it('should reject invalid credentials', async () => {
      const response = await authClient.loginUser({
        email: generateTestEmail('nonexistent-login'),
        password: WRONG_PASSWORD,
        type: 'staff'
      })

      expect(response.status).toBe(401)
      const data = await response.json() as AuthResponse
      expect(data.error).toContain('Invalid credentials')
    })

    it('should reject wrong password', async () => {
      const user = await registerUser('login-wrong-password')

      const response = await authClient.loginUser({
        email: user.email,
        password: WRONG_PASSWORD,
        type: 'staff'
      })

      expect(response.status).toBe(401)
      const data = await response.json() as AuthResponse
      expect(data.error).toContain('Invalid credentials')
    })

    it('should handle case-insensitive email', async () => {
      const user = await registerUser('login-case')

      const response = await authClient.loginUser({
        email: user.email.toUpperCase(),
        password: user.password,
        type: 'staff'
      })

      expect(response.status).toBe(200)
    })
  })

  describe('GET /auth/me', () => {
    it('should return user details when valid token provided', async () => {
      const user = await registerUser('auth-me')
      const token = await loginAndGetToken(user.email, user.password)

      const response = await authClient.makeRequest('/auth/me', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.email).toBe(user.email)
      expect(Array.isArray(data.roles)).toBe(true)
    })

    it('should reject request without token', async () => {
      const response = await authClient.makeRequest('/auth/me', {
        method: 'GET'
      })

      expect(response.status).toBe(401)
      const data = await response.json()
      expect(data.error).toContain('Unauthorized')
    })
  })

  describe('PATCH /auth/staff/:email/roles', () => {
    it('should allow admin to update user roles', async () => {
      const adminToken = await createAdminToken()
      const targetUser = await registerUser('roles-target')

      const response = await authClient.makeRequest(`/auth/staff/${encodeURIComponent(targetUser.email)}/roles`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({ roles: ['teacher'] })
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.message).toContain('updated successfully')
      expect(data.user.roles).toContain('teacher')
    })

    it('should reject invalid roles list', async () => {
      const adminToken = await createAdminToken()
      const targetUser = await registerUser('roles-invalid')

      const response = await authClient.makeRequest(`/auth/staff/${encodeURIComponent(targetUser.email)}/roles`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({ roles: ['teacher', INVALID_ROLE] })
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error.toLowerCase()).toContain('invalid')
    })

    it('should prevent non-admins from updating roles', async () => {
      const nonAdminUser = await registerUser('roles-non-admin')
      const nonAdminToken = await loginAndGetToken(nonAdminUser.email, nonAdminUser.password)
      const targetUser = await registerUser('roles-non-admin-target')

      const response = await authClient.makeRequest(`/auth/staff/${encodeURIComponent(targetUser.email)}/roles`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${nonAdminToken}`
        },
        body: JSON.stringify({ roles: ['teacher'] })
      })

      expect(response.status).toBe(403)
      const data = await response.json()
      expect(data.error).toContain('Admin role required')
    })

    it('should return 404 when updating non-existent user', async () => {
      const adminToken = await createAdminToken()

      const missingEmail = generateTestEmail('missing-role-user')
      const response = await authClient.makeRequest(`/auth/staff/${encodeURIComponent(missingEmail)}/roles`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({ roles: ['teacher'] })
      })

      expect(response.status).toBe(404)
      const data = await response.json()
      expect(data.error).toContain('not found')
    })
  })

  describe('DELETE /auth/staff/:email', () => {
    it('should delete an existing user by email', async () => {
      const user = await registerUser('delete-user')

      const response = await authClient.deleteUser(user.email)

      expect(response.status).toBe(200)
      const data = await response.json() as AuthResponse
      expect(data.message).toContain('deleted')

      const loginResponse = await authClient.loginUser({ email: user.email, password: user.password, type: 'staff' })

      expect(loginResponse.status).toBe(401)
    })

    it('should return 404 for missing user', async () => {
      const missingEmail = generateTestEmail('missing-delete-user')
      const response = await authClient.deleteUser(missingEmail)

      expect(response.status).toBe(404)
      const data = await response.json() as AuthResponse
      expect(data.error).toContain('not found')
    })
  })
})

