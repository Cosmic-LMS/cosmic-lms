import { loadEnvFileForIntegration, checkDatabaseEnvironment, verifyDatabaseConnection, createTestApp, startTestServer, cleanupTestData } from './setup'
import { describe, it, expect, beforeAll, afterEach, afterAll } from 'bun:test'
import { prisma } from '../../src/lib/prisma.js'
import authRoutes from '../../src/routes/auth'
import settingsRoutes from '../../src/routes/settings/index.js'
import { createAuthClient, type AuthResponse } from './helpers/index.js'
import { createTestUserData } from './helpers/test-factory.js'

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

  // Create test app with auth and settings routes
  const app = createTestApp([
    { path: '/auth', handler: authRoutes },
    { path: '/settings', handler: settingsRoutes }
  ])

  // Start test server
  const result = startTestServer(app, 5003)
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

describe('Settings API Integration Tests', () => {

  describe('GET /settings/profile', () => {
    it('should return user profile for authenticated staff', async () => {
      const user = await registerUser('profile-get-staff', {
        firstName: 'John',
        lastName: 'Doe'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await authClient.makeRequest('/settings/profile', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile).toBeDefined()
      expect(data.profile.firstName).toBe('John')
      expect(data.profile.lastName).toBe('Doe')
    })

    it('should return profile with null values for user without name', async () => {
      const userData = createTestUserData({ label: 'profile-get-no-name' })
      // Register without firstName/lastName
      await authClient.makeRequest('/auth/staff/register', {
        method: 'POST',
        body: JSON.stringify({
          email: userData.email,
          password: userData.password
        })
      })

      const token = await loginAndGetToken(userData.email, userData.password)

      const response = await authClient.makeRequest('/settings/profile', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile).toBeDefined()
      expect(data.profile.firstName).toBeNull()
      expect(data.profile.lastName).toBeNull()
    })

    it('should return avatarUrl in profile response', async () => {
      const user = await registerUser('profile-get-avatar', {
        firstName: 'Avatar',
        lastName: 'User'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await authClient.makeRequest('/settings/profile', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile).toBeDefined()
      expect(data.profile).toHaveProperty('avatarUrl')
      // Initially null since no avatar was set
      expect(data.profile.avatarUrl).toBeNull()
    })

    it('should reject request without authentication', async () => {
      const response = await authClient.makeRequest('/settings/profile', {
        method: 'GET'
      })

      expect(response.status).toBe(401)
      const data = await response.json()
      expect(data.error).toContain('Unauthorized')
    })
  })

  describe('PATCH /settings/profile', () => {
    it('should update firstName and lastName', async () => {
      const user = await registerUser('profile-update-both', {
        firstName: 'Original',
        lastName: 'Name'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await authClient.makeRequest('/settings/profile', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          firstName: 'Updated',
          lastName: 'User'
        })
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.message).toContain('updated successfully')
      expect(data.profile.firstName).toBe('Updated')
      expect(data.profile.lastName).toBe('User')
    })

    it('should update only firstName', async () => {
      const user = await registerUser('profile-update-first', {
        firstName: 'Original',
        lastName: 'Name'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await authClient.makeRequest('/settings/profile', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          firstName: 'NewFirst'
        })
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile.firstName).toBe('NewFirst')
      expect(data.profile.lastName).toBe('Name') // Should remain unchanged
    })

    it('should update only lastName', async () => {
      const user = await registerUser('profile-update-last', {
        firstName: 'Original',
        lastName: 'Name'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await authClient.makeRequest('/settings/profile', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          lastName: 'NewLast'
        })
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile.firstName).toBe('Original') // Should remain unchanged
      expect(data.profile.lastName).toBe('NewLast')
    })

    it('should allow setting name to empty string (null)', async () => {
      const user = await registerUser('profile-update-empty', {
        firstName: 'Original',
        lastName: 'Name'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await authClient.makeRequest('/settings/profile', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          firstName: '',
          lastName: ''
        })
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile.firstName).toBeNull()
      expect(data.profile.lastName).toBeNull()
    })

    it('should sanitize and trim whitespace', async () => {
      const user = await registerUser('profile-update-trim')
      const token = await loginAndGetToken(user.email, user.password)

      const response = await authClient.makeRequest('/settings/profile', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          firstName: '  John  ',
          lastName: '  Doe  '
        })
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile.firstName).toBe('John')
      expect(data.profile.lastName).toBe('Doe')
    })

    it('should reject firstName longer than 100 characters', async () => {
      const user = await registerUser('profile-update-long-first')
      const token = await loginAndGetToken(user.email, user.password)

      const longName = 'a'.repeat(101)
      const response = await authClient.makeRequest('/settings/profile', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          firstName: longName
        })
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('firstName')
      expect(data.error).toContain('100 characters')
    })

    it('should reject lastName longer than 100 characters', async () => {
      const user = await registerUser('profile-update-long-last')
      const token = await loginAndGetToken(user.email, user.password)

      const longName = 'a'.repeat(101)
      const response = await authClient.makeRequest('/settings/profile', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          lastName: longName
        })
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('lastName')
      expect(data.error).toContain('100 characters')
    })

    it('should reject request without authentication', async () => {
      const response = await authClient.makeRequest('/settings/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          firstName: 'Test'
        })
      })

      expect(response.status).toBe(401)
      const data = await response.json()
      expect(data.error).toContain('Unauthorized')
    })

    it('should persist profile changes', async () => {
      const user = await registerUser('profile-update-persist', {
        firstName: 'Original',
        lastName: 'Name'
      })
      const token = await loginAndGetToken(user.email, user.password)

      // Update profile
      await authClient.makeRequest('/settings/profile', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          firstName: 'Persisted',
          lastName: 'Changes'
        })
      })

      // Get profile again to verify persistence
      const getResponse = await authClient.makeRequest('/settings/profile', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      expect(getResponse.status).toBe(200)
      const data = await getResponse.json()
      expect(data.profile.firstName).toBe('Persisted')
      expect(data.profile.lastName).toBe('Changes')
    })
  })
})
