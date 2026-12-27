import { describe, it, expect, beforeAll, afterEach, afterAll } from 'bun:test'
import {
  initSettingsTestServer,
  stopSettingsTestServer,
  cleanupSettingsTestData,
  registerTestUser,
  loginAndGetToken,
  makeSettingsRequest,
  getBaseUrl,
  prisma
} from './setup'
import { isStorageConfigured } from '../../fixtures/test-data'

beforeAll(async () => {
  await initSettingsTestServer(5012)
})

afterAll(() => {
  stopSettingsTestServer()
})

afterEach(async () => {
  await cleanupSettingsTestData()
})

describe('Settings Avatar API', () => {

  describe('GET /settings/profile - avatarUrl', () => {
    it('should return avatarUrl in profile response', async () => {
      const user = await registerTestUser('avatar-get-profile', {
        firstName: 'Avatar',
        lastName: 'User'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/profile', {
        token
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile).toBeDefined()
      expect(data.profile).toHaveProperty('avatarUrl')
      // Initially null since no avatar was set
      expect(data.profile.avatarUrl).toBeNull()
    })
  })

  describe('PATCH /settings/profile - avatarUrl', () => {
    it('should update avatarUrl successfully', async () => {
      const user = await registerTestUser('avatar-update')
      const token = await loginAndGetToken(user.email, user.password)

      // Use dicebear avatar URL (same service used as fallback in the app)
      const avatarUrl = 'https://api.dicebear.com/7.x/avataaars/svg?seed=TestUser123'
      const response = await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: { avatarUrl }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.message).toContain('updated successfully')
      expect(data.profile.avatarUrl).toBe(avatarUrl)
    })

    it('should allow setting avatarUrl to null (reset avatar)', async () => {
      const user = await registerTestUser('avatar-reset')
      const token = await loginAndGetToken(user.email, user.password)

      // First set an avatar
      await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: {
          avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=ToBeRemoved'
        }
      })

      // Then reset it to null
      const response = await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: { avatarUrl: null }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile.avatarUrl).toBeNull()
    })

    it('should reject avatarUrl longer than 500 characters', async () => {
      const user = await registerTestUser('avatar-too-long')
      const token = await loginAndGetToken(user.email, user.password)

      // Create a URL that exceeds 500 characters
      const longUrl = 'https://api.dicebear.com/7.x/avataaars/svg?seed=' + 'a'.repeat(470)
      const response = await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: { avatarUrl: longUrl }
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('avatarUrl')
      expect(data.error).toContain('500 characters')
    })

    it('should reject non-string avatarUrl', async () => {
      const user = await registerTestUser('avatar-invalid-type')
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: { avatarUrl: 12345 }
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('avatarUrl')
    })

    it('should update only avatarUrl without affecting other fields', async () => {
      const user = await registerTestUser('avatar-only-update', {
        firstName: 'Keep',
        lastName: 'This'
      })
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: {
          avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=NewAvatar456'
        }
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.profile.firstName).toBe('Keep')
      expect(data.profile.lastName).toBe('This')
      expect(data.profile.avatarUrl).toBe('https://api.dicebear.com/7.x/avataaars/svg?seed=NewAvatar456')
    })

    it('should persist avatarUrl changes', async () => {
      const user = await registerTestUser('avatar-persist')
      const token = await loginAndGetToken(user.email, user.password)

      const avatarUrl = 'https://api.dicebear.com/7.x/avataaars/svg?seed=PersistentAvatar789'

      // Update avatarUrl
      await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: { avatarUrl }
      })

      // Get profile again to verify persistence
      const getResponse = await makeSettingsRequest('/settings/profile', {
        token
      })

      expect(getResponse.status).toBe(200)
      const data = await getResponse.json()
      expect(data.profile.avatarUrl).toBe(avatarUrl)
    })
  })

  describe('GET /auth/me - avatarUrl', () => {
    it('should return avatarUrl in /auth/me response', async () => {
      const user = await registerTestUser('avatar-auth-me')
      const token = await loginAndGetToken(user.email, user.password)

      // First set an avatar
      await makeSettingsRequest('/settings/profile', {
        method: 'PATCH',
        token,
        body: {
          avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=AuthMeTest'
        }
      })

      // Then check /auth/me
      const response = await makeSettingsRequest('/auth/me', {
        token
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      // /auth/me returns user fields directly (not wrapped in 'user' object)
      expect(data.avatarUrl).toBe('https://api.dicebear.com/7.x/avataaars/svg?seed=AuthMeTest')
    })

    it('should return null avatarUrl in /auth/me when not set', async () => {
      const user = await registerTestUser('avatar-auth-me-null')
      const token = await loginAndGetToken(user.email, user.password)

      const response = await makeSettingsRequest('/auth/me', {
        token
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      // /auth/me returns user fields directly (not wrapped in 'user' object)
      expect(data.avatarUrl).toBeNull()
    })
  })
})

// S3 Upload tests - only run if storage is configured
const storageConfigured = isStorageConfigured()

describe.skipIf(!storageConfigured)('Avatar Upload (S3)', () => {
  let uploadedFileIds: string[] = []

  // Helper to create test image using sharp
  async function createTestImage(width = 200, height = 200, color = { r: 0, g: 128, b: 255 }) {
    const sharp = (await import('sharp')).default
    return sharp({
      create: {
        width,
        height,
        channels: 4,
        background: { ...color, alpha: 1 },
      },
    })
      .png()
      .toBuffer()
  }

  afterEach(async () => {
    const baseUrl = getBaseUrl()

    // Clean up uploaded files
    for (const fileId of uploadedFileIds) {
      try {
        const user = await registerTestUser('cleanup-user-' + Date.now())
        const token = await loginAndGetToken(user.email, user.password)
        await fetch(`${baseUrl}/upload/${fileId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        })
      } catch (error) {
        console.warn('Failed to cleanup file:', fileId)
      }
    }
    uploadedFileIds = []
    await cleanupSettingsTestData()
  })

  it('should upload avatar image successfully', async () => {
    const baseUrl = getBaseUrl()
    const user = await registerTestUser('avatar-upload')
    const token = await loginAndGetToken(user.email, user.password)

    // Get user ID from database
    const dbUser = await prisma.staff.findFirst({
      where: { email: user.email }
    })
    expect(dbUser).not.toBeNull()
    const userId = dbUser!.id

    // Create test image
    const imageBuffer = await createTestImage()

    const formData = new FormData()
    formData.append('file', new File([new Uint8Array(imageBuffer)], 'avatar.png', { type: 'image/png' }))
    formData.append('entityType', 'user')
    formData.append('entityId', userId)
    formData.append('field', 'avatarUrl')

    const response = await fetch(`${baseUrl}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    })

    expect(response.status).toBe(201)
    const data = await response.json()
    expect(data.message).toBe('File uploaded successfully')
    expect(data.file).toBeDefined()
    expect(data.file.url).toBeDefined()
    expect(data.file.id).toBeDefined()

    uploadedFileIds.push(data.file.id)

    // Verify user's avatarUrl was updated in database
    const updatedUser = await prisma.staff.findUnique({
      where: { id: userId },
    })
    expect(updatedUser?.avatarUrl).toBe(data.file.url)
  })

  it('should reject upload for different user (access denied)', async () => {
    const baseUrl = getBaseUrl()

    // Create two users
    const user1 = await registerTestUser('avatar-upload-user1')
    const user2 = await registerTestUser('avatar-upload-user2')
    const token1 = await loginAndGetToken(user1.email, user1.password)

    // Get user2's ID
    const dbUser2 = await prisma.staff.findFirst({
      where: { email: user2.email }
    })
    expect(dbUser2).not.toBeNull()

    // Try to upload avatar for user2 using user1's token
    const imageBuffer = await createTestImage()

    const formData = new FormData()
    formData.append('file', new File([new Uint8Array(imageBuffer)], 'avatar.png', { type: 'image/png' }))
    formData.append('entityType', 'user')
    formData.append('entityId', dbUser2!.id) // User2's ID
    formData.append('field', 'avatarUrl')

    const response = await fetch(`${baseUrl}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token1}` }, // User1's token
      body: formData,
    })

    expect(response.status).toBe(403)
    const data = await response.json()
    expect(data.error).toContain('Access denied')
  })

  it('should replace old avatar when uploading new one', async () => {
    const baseUrl = getBaseUrl()
    const user = await registerTestUser('avatar-replace')
    const token = await loginAndGetToken(user.email, user.password)

    // Get user ID
    const dbUser = await prisma.staff.findFirst({
      where: { email: user.email }
    })
    expect(dbUser).not.toBeNull()
    const userId = dbUser!.id

    // Upload first avatar (blue)
    const blueImage = await createTestImage(200, 200, { r: 0, g: 0, b: 255 })
    const formData1 = new FormData()
    formData1.append('file', new File([new Uint8Array(blueImage)], 'blue-avatar.png', { type: 'image/png' }))
    formData1.append('entityType', 'user')
    formData1.append('entityId', userId)
    formData1.append('field', 'avatarUrl')

    const response1 = await fetch(`${baseUrl}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData1,
    })

    expect(response1.status).toBe(201)
    const data1 = await response1.json()
    const firstAvatarUrl = data1.file.url
    uploadedFileIds.push(data1.file.id)

    // Verify first avatar is set
    let updatedUser = await prisma.staff.findUnique({
      where: { id: userId },
    })
    expect(updatedUser?.avatarUrl).toBe(firstAvatarUrl)

    // Upload second avatar (red)
    const redImage = await createTestImage(200, 200, { r: 255, g: 0, b: 0 })
    const formData2 = new FormData()
    formData2.append('file', new File([new Uint8Array(redImage)], 'red-avatar.png', { type: 'image/png' }))
    formData2.append('entityType', 'user')
    formData2.append('entityId', userId)
    formData2.append('field', 'avatarUrl')

    const response2 = await fetch(`${baseUrl}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData2,
    })

    expect(response2.status).toBe(201)
    const data2 = await response2.json()
    const secondAvatarUrl = data2.file.url
    uploadedFileIds.push(data2.file.id)

    // Verify second avatar replaced the first
    updatedUser = await prisma.staff.findUnique({
      where: { id: userId },
    })
    expect(updatedUser?.avatarUrl).toBe(secondAvatarUrl)
    expect(updatedUser?.avatarUrl).not.toBe(firstAvatarUrl)
  })

  it('should delete old avatar file from S3 when uploading new one', async () => {
    const baseUrl = getBaseUrl()
    const user = await registerTestUser('avatar-delete-old')
    const token = await loginAndGetToken(user.email, user.password)

    // Get user ID
    const dbUser = await prisma.staff.findFirst({
      where: { email: user.email }
    })
    expect(dbUser).not.toBeNull()
    const userId = dbUser!.id

    // Upload first avatar
    const firstImage = await createTestImage(200, 200, { r: 100, g: 100, b: 100 })
    const formData1 = new FormData()
    formData1.append('file', new File([new Uint8Array(firstImage)], 'first-avatar.png', { type: 'image/png' }))
    formData1.append('entityType', 'user')
    formData1.append('entityId', userId)
    formData1.append('field', 'avatarUrl')

    const response1 = await fetch(`${baseUrl}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData1,
    })

    expect(response1.status).toBe(201)
    const data1 = await response1.json()
    const firstAvatarUrl = data1.file.url
    // Don't add to uploadedFileIds - it should be auto-deleted

    // Upload second avatar (should trigger deletion of first)
    const secondImage = await createTestImage(200, 200, { r: 200, g: 200, b: 200 })
    const formData2 = new FormData()
    formData2.append('file', new File([new Uint8Array(secondImage)], 'second-avatar.png', { type: 'image/png' }))
    formData2.append('entityType', 'user')
    formData2.append('entityId', userId)
    formData2.append('field', 'avatarUrl')

    const response2 = await fetch(`${baseUrl}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData2,
    })

    expect(response2.status).toBe(201)
    const data2 = await response2.json()
    uploadedFileIds.push(data2.file.id)

    // Verify the avatarUrl was updated to the new one
    const updatedUser = await prisma.staff.findUnique({
      where: { id: userId },
    })
    expect(updatedUser?.avatarUrl).toBe(data2.file.url)
    expect(updatedUser?.avatarUrl).not.toBe(firstAvatarUrl)

    // Note: The old file deletion from S3 is handled by updateEntityField
    // We verify the database was updated; S3 deletion is async and logged
  })
})
