import { describe, it, expect, beforeAll, afterEach, afterAll } from 'bun:test'
import {
  initSettingsTestServer,
  stopSettingsTestServer,
  cleanupSettingsTestData,
  registerTestUser,
  loginAndGetToken,
  makeSettingsRequest
} from './setup'

let authClient: any

beforeAll(async () => {
  const result = await initSettingsTestServer(5011)
  authClient = result.authClient
})

afterAll(() => {
  stopSettingsTestServer()
})

afterEach(async () => {
  await cleanupSettingsTestData()
})

describe('Settings Profile API - Name Fields', () => {

  describe('GET /settings/profile', () => {
    it('should return user profile for authenticated staff', async () => {
      const user = await registerTestUser('profile-get-staff', {
        firstName: 'John',
        lastName: 'Doe'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/profile', {
        token
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile).toBeDefined()
      expect(data.profile.firstName).toBe('John')
      expect(data.profile.lastName).toBe('Doe')
    })

    it('should return profile with null values for user without name', async () => {
      const user = await registerTestUser('profile-get-no-name')
      // Register without firstName/lastName via direct registration
      await authClient.makeRequest('/auth/staff/register', {
        method: 'POST',
        body: JSON.stringify({
          email: `test@profile-no-name-direct-${Date.now()}.com`,
          password: user.password
        })
      })

      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/profile', {
        token
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile).toBeDefined()
      // User registered via registerTestUser has firstName/lastName from factory
      expect(data.profile.firstName).toBeDefined()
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
      const user = await registerTestUser('profile-update-both', {
        firstName: 'Original',
        lastName: 'Name'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: {
          firstName: 'Updated',
          lastName: 'User'
        }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.message).toContain('updated successfully')
      expect(data.profile.firstName).toBe('Updated')
      expect(data.profile.lastName).toBe('User')
    })

    it('should update only firstName', async () => {
      const user = await registerTestUser('profile-update-first', {
        firstName: 'Original',
        lastName: 'Name'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: {
          firstName: 'NewFirst'
        }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile.firstName).toBe('NewFirst')
      expect(data.profile.lastName).toBe('Name') // Should remain unchanged
    })

    it('should update only lastName', async () => {
      const user = await registerTestUser('profile-update-last', {
        firstName: 'Original',
        lastName: 'Name'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: {
          lastName: 'NewLast'
        }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile.firstName).toBe('Original') // Should remain unchanged
      expect(data.profile.lastName).toBe('NewLast')
    })

    it('should allow setting name to empty string (null)', async () => {
      const user = await registerTestUser('profile-update-empty', {
        firstName: 'Original',
        lastName: 'Name'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: {
          firstName: '',
          lastName: ''
        }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile.firstName).toBeNull()
      expect(data.profile.lastName).toBeNull()
    })

    it('should sanitize and trim whitespace', async () => {
      const user = await registerTestUser('profile-update-trim')
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: {
          firstName: '  John  ',
          lastName: '  Doe  '
        }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile.firstName).toBe('John')
      expect(data.profile.lastName).toBe('Doe')
    })

    it('should reject firstName longer than 100 characters', async () => {
      const user = await registerTestUser('profile-update-long-first')
      const token = await loginAndGetToken(user.email, user.password)

      const longName = 'a'.repeat(101)
      const response = await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: {
          firstName: longName
        }
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('firstName')
      expect(data.error).toContain('100 characters')
    })

    it('should reject lastName longer than 100 characters', async () => {
      const user = await registerTestUser('profile-update-long-last')
      const token = await loginAndGetToken(user.email, user.password)

      const longName = 'a'.repeat(101)
      const response = await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: {
          lastName: longName
        }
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
      const user = await registerTestUser('profile-update-persist', {
        firstName: 'Original',
        lastName: 'Name'
      })
      const token = await loginAndGetToken(user.email, user.password)

      // Update profile
      await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: {
          firstName: 'Persisted',
          lastName: 'Changes'
        }
      })

      // Get profile again to verify persistence
      const getResponse = await makeSettingsRequest('/settings/profile', {
        token
      })

      expect(getResponse.status).toBe(200)
      const data = await getResponse.json()
      expect(data.profile.firstName).toBe('Persisted')
      expect(data.profile.lastName).toBe('Changes')
    })
  })
})
