import { describe, it, expect, beforeAll, afterEach, afterAll } from 'bun:test'
import {
  initSettingsTestServer,
  stopSettingsTestServer,
  cleanupSettingsTestData,
  registerTestUser,
  loginAndGetToken,
  makeSettingsRequest,
  prisma
} from './setup'

beforeAll(async () => {
  await initSettingsTestServer(5013)
})

afterAll(() => {
  stopSettingsTestServer()
})

afterEach(async () => {
  await cleanupSettingsTestData()
})

describe('Settings Branding API', () => {

  describe('GET /settings/branding', () => {
    it('should return branding for authenticated user', async () => {
      const user = await registerTestUser('branding-get')
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/branding', {
        token
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.branding).toBeDefined()
      expect(data.branding).toHaveProperty('schoolName')
      expect(data.branding).toHaveProperty('schoolTagline')
      expect(data.branding).toHaveProperty('schoolIcon')
    })

    it('should return 401 without authentication', async () => {
      const response = await makeSettingsRequest('/settings/branding', {
        token: 'invalid-token'
      })

      expect(response.status).toBe(401)
    })
  })

  describe('PATCH /settings/branding - Authorization', () => {
    it('should allow admin to update branding', async () => {
      // Register admin user
      const user = await registerTestUser('branding-admin', {
        roles: ['admin']
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: { schoolName: 'Updated School Name' }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.branding.schoolName).toBe('Updated School Name')
    })

    it('should reject non-admin user', async () => {
      // Register regular user (student role by default)
      const user = await registerTestUser('branding-nonadmin', {
        roles: ['student']
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: { schoolName: 'Should Not Work' }
      })

      expect(response.status).toBe(403)
    })

    it('should reject unauthenticated request', async () => {
      const response = await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token: 'invalid-token',
        body: { schoolName: 'Should Not Work' }
      })

      expect(response.status).toBe(401)
    })
  })

  describe('PATCH /settings/branding - Validation', () => {
    it('should validate schoolName max 100 chars', async () => {
      const user = await registerTestUser('branding-name-long', {
        roles: ['admin']
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: { schoolName: 'a'.repeat(101) }
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('schoolName')
    })

    it('should validate schoolTagline max 255 chars', async () => {
      const user = await registerTestUser('branding-tagline-long', {
        roles: ['admin']
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: { schoolTagline: 'a'.repeat(256) }
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('schoolTagline')
    })

    it('should validate schoolIcon is valid URL', async () => {
      const user = await registerTestUser('branding-icon-invalid', {
        roles: ['admin']
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: { schoolIcon: 'not-a-valid-url' }
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('schoolIcon')
    })

    it('should accept valid schoolIcon URL', async () => {
      const user = await registerTestUser('branding-icon-valid', {
        roles: ['admin']
      })
      const token = await loginAndGetToken(user.email, user.password)

      const iconUrl = 'https://example.com/icon.png'
      const response = await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: { schoolIcon: iconUrl }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.branding.schoolIcon).toBe(iconUrl)
    })

    it('should accept null schoolIcon (remove icon)', async () => {
      const user = await registerTestUser('branding-icon-null', {
        roles: ['admin']
      })
      const token = await loginAndGetToken(user.email, user.password)

      // First set an icon
      await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: { schoolIcon: 'https://example.com/icon.png' }
      })

      // Then remove it
      const response = await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: { schoolIcon: null }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.branding.schoolIcon).toBeNull()
    })

    it('should validate schoolIcon max 500 chars', async () => {
      const user = await registerTestUser('branding-icon-toolong', {
        roles: ['admin']
      })
      const token = await loginAndGetToken(user.email, user.password)

      // Create a valid URL that exceeds 500 characters
      const longUrl = 'https://example.com/icon/' + 'a'.repeat(480) + '.png'
      const response = await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: { schoolIcon: longUrl }
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('schoolIcon')
    })
  })

  describe('PATCH /settings/branding - Partial Updates', () => {
    it('should update only schoolName without affecting other fields', async () => {
      const user = await registerTestUser('branding-partial-name', {
        roles: ['admin']
      })
      const token = await loginAndGetToken(user.email, user.password)

      // First set all fields
      await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: {
          schoolName: 'Original Name',
          schoolTagline: 'Original Tagline',
          schoolIcon: 'https://example.com/original.png'
        }
      })

      // Update only schoolName
      const response = await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: { schoolName: 'Updated Name' }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.branding.schoolName).toBe('Updated Name')
      expect(data.branding.schoolTagline).toBe('Original Tagline')
      expect(data.branding.schoolIcon).toBe('https://example.com/original.png')
    })

    it('should update only schoolIcon without affecting other fields', async () => {
      const user = await registerTestUser('branding-partial-icon', {
        roles: ['admin']
      })
      const token = await loginAndGetToken(user.email, user.password)

      // First set all fields
      await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: {
          schoolName: 'Keep This Name',
          schoolTagline: 'Keep This Tagline',
          schoolIcon: 'https://example.com/old.png'
        }
      })

      // Update only schoolIcon
      const response = await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: { schoolIcon: 'https://example.com/new.png' }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.branding.schoolName).toBe('Keep This Name')
      expect(data.branding.schoolTagline).toBe('Keep This Tagline')
      expect(data.branding.schoolIcon).toBe('https://example.com/new.png')
    })

    it('should update all fields at once', async () => {
      const user = await registerTestUser('branding-all-fields', {
        roles: ['admin']
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: {
          schoolName: 'New School',
          schoolTagline: 'New Tagline',
          schoolIcon: 'https://example.com/new-icon.png'
        }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.branding.schoolName).toBe('New School')
      expect(data.branding.schoolTagline).toBe('New Tagline')
      expect(data.branding.schoolIcon).toBe('https://example.com/new-icon.png')
    })

    it('should persist branding changes in database', async () => {
      const user = await registerTestUser('branding-persist', {
        roles: ['admin']
      })
      const token = await loginAndGetToken(user.email, user.password)

      // Get tenant ID from user
      const dbUser = await prisma.staff.findFirst({
        where: { email: user.email }
      })
      expect(dbUser).not.toBeNull()

      // Update branding
      await makeSettingsRequest('/settings/branding', {
        method: 'PATCH',
        token,
        body: {
          schoolName: 'Persisted School',
          schoolIcon: 'https://example.com/persisted.png'
        }
      })

      // Verify in database
      const tenant = await prisma.tenant.findUnique({
        where: { id: dbUser!.tenantId }
      })
      expect(tenant?.schoolName).toBe('Persisted School')
      expect(tenant?.schoolIcon).toBe('https://example.com/persisted.png')

      // Verify via GET endpoint
      const getResponse = await makeSettingsRequest('/settings/branding', {
        token
      })

      expect(getResponse.status).toBe(200)
      const data = await getResponse.json()
      expect(data.branding.schoolName).toBe('Persisted School')
      expect(data.branding.schoolIcon).toBe('https://example.com/persisted.png')
    })
  })
})
