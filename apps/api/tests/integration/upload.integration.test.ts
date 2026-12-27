import { describe, it, expect, beforeAll, afterEach, afterAll } from 'bun:test'
import { Hono } from 'hono'
import { prisma } from '../../src/lib/prisma'
import upload from '../../src/routes/upload'
import { generateToken } from '../../src/lib/auth'
import { isStorageConfigured } from '../fixtures/test-data'
import type { Tenant, Staff, Course, Profession } from '@prisma/client'

const shouldSkip = !isStorageConfigured()

if (shouldSkip) {
  console.warn('⚠️  Skipping Upload API E2E tests - storage not configured')
  console.warn('   Set AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, S3_BUCKET to enable')
}

describe.skipIf(shouldSkip)('Upload API E2E Tests', () => {
  let app: ReturnType<typeof Bun.serve>
  let baseUrl: string
  let authToken: string
  let testTenant: Tenant
  let testUser: Staff
  let testProfession: Profession
  let testCourse: Course
  let uploadedFileIds: string[] = []

  beforeAll(async () => {
    // Clean up any leftover test data from previous failed runs
    try {
      await prisma.course.deleteMany({
        where: {
          slug: { startsWith: 'test-course-' }
        }
      })
      await prisma.profession.deleteMany({
        where: {
          slug: { startsWith: 'test-prof-' }
        }
      })
      await prisma.staff.deleteMany({
        where: {
          email: { startsWith: 'test-upload-' }
        }
      })
      await prisma.tenant.deleteMany({
        where: {
          slug: { startsWith: 'test-upload-' }
        }
      })
    } catch (error) {
      console.warn('Pre-cleanup warning:', error)
    }

    // Create Hono app with upload routes
    const honoApp = new Hono()
    honoApp.route('/upload', upload)

    // Start server
    app = Bun.serve({
      port: 0, // random available port
      fetch: honoApp.fetch,
    })

    baseUrl = `http://localhost:${app.port}`

    // Create test tenant (let DB assign ID)
    const timestamp = Date.now()
    const randomSuffix = Math.random().toString(36).substring(7)

    testTenant = await prisma.tenant.create({
      data: {
        name: `Test Tenant Upload ${timestamp}`,
        slug: `test-upload-${timestamp}-${randomSuffix}`,
        metadata: {},
      },
    })

    // Create test user (let DB assign ID)
    testUser = await prisma.staff.create({
      data: {
        email: `test-upload-${timestamp}-${randomSuffix}@example.com`,
        passwordHash: 'test-hash',
        firstName: 'Test',
        lastName: 'User',
        roles: ['admin'],
        tenantId: testTenant.id,
      },
    })

    // Create test profession (let DB assign ID)
    testProfession = await prisma.profession.create({
      data: {
        title: `Test Profession ${timestamp}`,
        slug: `test-prof-${timestamp}-${randomSuffix}`,
        description: 'Test profession for upload tests',
        tenantId: testTenant.id,
      },
    })

    // Create test course (let DB assign ID)
    testCourse = await prisma.course.create({
      data: {
        title: `Test Course ${timestamp}`,
        slug: `test-course-${timestamp}-${randomSuffix}`,
        description: 'Test course for upload tests',
        professionId: testProfession.id,
        tenantId: testTenant.id,
      },
    })

    // Generate proper JWT token for authentication
    authToken = generateToken(testUser.id, testUser.email, testUser.roles, testTenant.id, testTenant.slug, 'staff')
  })

  afterEach(async () => {
    // Delete all uploaded files
    for (const fileId of uploadedFileIds) {
      try {
        await fetch(`${baseUrl}/upload/${fileId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        })
      } catch (error) {
        console.error('Failed to delete file:', fileId, error)
      }
    }
    uploadedFileIds = []

    // Delete all storage files for this tenant
    await prisma.storageFile.deleteMany({
      where: { tenantId: testTenant.id },
    })
  })

  afterAll(async () => {
    // Clean up in reverse order of creation
    try {
      // Delete course
      if (testCourse) {
        await prisma.course.delete({ where: { id: testCourse.id } }).catch(() => {})
      }

      // Delete profession
      if (testProfession) {
        await prisma.profession.delete({ where: { id: testProfession.id } }).catch(() => {})
      }

      // Delete user
      if (testUser) {
        await prisma.staff.delete({ where: { id: testUser.id } }).catch(() => {})
      }

      // Delete tenant
      if (testTenant) {
        await prisma.tenant.delete({ where: { id: testTenant.id } }).catch(() => {})
      }
    } catch (error) {
      console.error('Cleanup error:', error)
    }

    // Stop server
    app.stop()
  })

  describe('POST /upload', () => {
    it('should upload an image file successfully', async () => {
      // Create test image
      const sharp = (await import('sharp')).default
      const imageBuffer = await sharp({
        create: {
          width: 200,
          height: 200,
          channels: 4,
          background: { r: 0, g: 128, b: 255, alpha: 1 },
        },
      })
        .png()
        .toBuffer()

      const formData = new FormData()
      formData.append('file', new File([new Uint8Array(imageBuffer)], 'test.png', { type: 'image/png' }))
      formData.append('entityType', 'course')
      formData.append('entityId', testCourse.id.toString())
      formData.append('field', 'logoUrl')

      const response = await fetch(`${baseUrl}/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: formData,
      })

      expect(response.status).toBe(201)
      const data = await response.json()
      expect(data.message).toBe('File uploaded successfully')
      expect(data.file).toBeDefined()
      expect(data.file.url).toBeDefined()
      expect(data.file.id).toBeDefined()

      uploadedFileIds.push(data.file.id)

      // Verify course was updated with new URL
      const updatedCourse = await prisma.course.findUnique({
        where: { id: testCourse.id },
      })
      expect(updatedCourse?.logoUrl).toBe(data.file.url)
    })

    it('should reject file without required fields', async () => {
      const sharp = (await import('sharp')).default
      const imageBuffer = await sharp({
        create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } },
      })
        .png()
        .toBuffer()

      const formData = new FormData()
      formData.append('file', new File([new Uint8Array(imageBuffer)], 'test.png', { type: 'image/png' }))
      // Missing entityType, entityId, field

      const response = await fetch(`${baseUrl}/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: formData,
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('required')
    })

    it('should reject unsupported file type', async () => {
      const formData = new FormData()
      formData.append('file', new File([new Uint8Array([1, 2, 3])], 'test.exe', { type: 'application/x-msdownload' }))
      formData.append('entityType', 'course')
      formData.append('entityId', testCourse.id.toString())
      formData.append('field', 'logoUrl')

      const response = await fetch(`${baseUrl}/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: formData,
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('Unsupported file type')
    })

    it('should reject file that is too large', async () => {
      // Create buffer larger than 10MB (image limit)
      const largeBuffer = Buffer.alloc(11 * 1024 * 1024)

      const formData = new FormData()
      formData.append('file', new File([new Uint8Array(largeBuffer)], 'large.png', { type: 'image/png' }))
      formData.append('entityType', 'course')
      formData.append('entityId', testCourse.id.toString())
      formData.append('field', 'logoUrl')

      const response = await fetch(`${baseUrl}/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: formData,
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toContain('too large')
    })
  })

  describe('GET /upload/status', () => {
    it('should return storage configuration status', async () => {
      const response = await fetch(`${baseUrl}/upload/status`, {
        headers: { Authorization: `Bearer ${authToken}` },
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data).toHaveProperty('configured')
      expect(data).toHaveProperty('maxFileSizes')
      expect(data).toHaveProperty('allowedTypes')
      expect(data).toHaveProperty('diagnostics')
    })
  })

  describe('GET /upload/entity/:entityType/:entityId', () => {
    it('should return files for entity', async () => {
      const response = await fetch(
        `${baseUrl}/upload/entity/course/${testCourse.id}`,
        {
          headers: { Authorization: `Bearer ${authToken}` },
        }
      )

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data).toHaveProperty('files')
      expect(Array.isArray(data.files)).toBe(true)
    })
  })

  describe('DELETE /upload/:fileId', () => {
    it('should delete uploaded file', async () => {
      // First upload a file
      const sharp = (await import('sharp')).default
      const imageBuffer = await sharp({
        create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } },
      })
        .png()
        .toBuffer()

      const formData = new FormData()
      formData.append('file', new File([new Uint8Array(imageBuffer)], 'test.png', { type: 'image/png' }))
      formData.append('entityType', 'course')
      formData.append('entityId', testCourse.id.toString())
      formData.append('field', 'logoUrl')

      const uploadResponse = await fetch(`${baseUrl}/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: formData,
      })

      const uploadData = await uploadResponse.json()
      const fileId = uploadData.file.id

      // Now delete it
      const deleteResponse = await fetch(`${baseUrl}/upload/${fileId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      })

      expect(deleteResponse.status).toBe(200)
      const deleteData = await deleteResponse.json()
      expect(deleteData.message).toContain('deleted successfully')

      // Verify file was deleted from database
      const file = await prisma.storageFile.findUnique({
        where: { id: fileId },
      })
      expect(file).toBeNull()
    })
  })
})
