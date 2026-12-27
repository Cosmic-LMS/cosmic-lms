import { describe, it, expect, beforeAll, afterEach, afterAll } from 'bun:test'
import { S3Provider } from '../../src/lib/storage/providers/s3-provider'
import type { S3ProviderConfig } from '../../src/lib/storage/providers/s3-provider'
import { processImage } from '../../src/lib/storage/image-processor'
import { isStorageConfigured, TEST_FILE_PREFIX } from '../fixtures/test-data'
import sharp from 'sharp'

// Skip tests if storage is not configured
const shouldSkip = !isStorageConfigured()

if (shouldSkip) {
  console.log('⚠️  Skipping storage integration tests - storage not configured')
  console.log('   Set AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, S3_BUCKET to run these tests')
}

describe('Storage Integration Tests', () => {
  let provider: S3Provider
  let uploadedKeys: string[] = []

  beforeAll(() => {
    if (shouldSkip) return

    const config: S3ProviderConfig = {
      endpoint: `https://s3.${process.env.AWS_REGION}.amazonaws.com`,
      region: process.env.AWS_REGION!,
      bucket: process.env.S3_BUCKET!,
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      publicUrl: process.env.CLOUDFRONT_URL
    }

    provider = new S3Provider(config)
  })

  afterEach(async () => {
    if (shouldSkip || uploadedKeys.length === 0) return

    // Clean up uploaded files
    console.log(`🧹 Cleaning up ${uploadedKeys.length} test files...`)
    for (const key of uploadedKeys) {
      try {
        await provider.delete(key)
      } catch (error) {
        console.warn(`Failed to delete ${key}:`, error)
      }
    }
    uploadedKeys = []
  })

  afterAll(async () => {
    if (shouldSkip) return

    // Final cleanup - delete all files with test prefix
    console.log('🧹 Final cleanup of test files...')
    try {
      const testFiles = await provider.listObjects(TEST_FILE_PREFIX)
      if (testFiles.length > 0) {
        await provider.deleteMany(testFiles.map(f => f.key))
        console.log(`✅ Cleaned up ${testFiles.length} remaining test files`)
      }
    } catch (error) {
      console.warn('Final cleanup warning:', error)
    }
  })

  describe('Basic S3 Operations', () => {
    it('should verify bucket access', async () => {
      if (shouldSkip) return

      const result = await provider.verify()
      expect(result.success).toBe(true)
    })

    it('should upload and verify file exists', async () => {
      if (shouldSkip) return

      const key = `${TEST_FILE_PREFIX}test-file-${Date.now()}.txt`
      uploadedKeys.push(key)

      const buffer = Buffer.from('Hello from integration test!')

      // Upload
      const uploadResult = await provider.upload({
        key,
        body: buffer,
        contentType: 'text/plain',
        contentLength: buffer.length
      })

      expect(uploadResult.success).toBe(true)
      if (!uploadResult.success) return

      expect(uploadResult.key).toBe(key)
      expect(uploadResult.url).toContain(key)

      // Verify exists
      const exists = await provider.exists(key)
      expect(exists).toBe(true)

      // Get size
      const size = await provider.getObjectSize(key)
      expect(size).toBe(buffer.length)
    })

    it('should delete file successfully', async () => {
      if (shouldSkip) return

      const key = `${TEST_FILE_PREFIX}delete-test-${Date.now()}.txt`
      const buffer = Buffer.from('Delete me')

      // Upload first
      await provider.upload({
        key,
        body: buffer,
        contentType: 'text/plain',
        contentLength: buffer.length
      })

      // Verify exists
      let exists = await provider.exists(key)
      expect(exists).toBe(true)

      // Delete
      const deleteResult = await provider.delete(key)
      expect(deleteResult.success).toBe(true)

      // Verify deleted
      exists = await provider.exists(key)
      expect(exists).toBe(false)
    })

    it('should list objects with prefix', async () => {
      if (shouldSkip) return

      // Upload test files
      const keys = [
        `${TEST_FILE_PREFIX}list-test-1-${Date.now()}.txt`,
        `${TEST_FILE_PREFIX}list-test-2-${Date.now()}.txt`
      ]
      uploadedKeys.push(...keys)

      for (const key of keys) {
        await provider.upload({
          key,
          body: Buffer.from('test'),
          contentType: 'text/plain',
          contentLength: 4
        })
      }

      // List
      const objects = await provider.listObjects(TEST_FILE_PREFIX)
      expect(objects.length).toBeGreaterThanOrEqual(2)

      const foundKeys = objects.map(o => o.key)
      for (const key of keys) {
        expect(foundKeys).toContain(key)
      }
    })

    it('should delete multiple files', async () => {
      if (shouldSkip) return

      const keys = [
        `${TEST_FILE_PREFIX}batch-1-${Date.now()}.txt`,
        `${TEST_FILE_PREFIX}batch-2-${Date.now()}.txt`,
        `${TEST_FILE_PREFIX}batch-3-${Date.now()}.txt`
      ]

      // Upload
      for (const key of keys) {
        await provider.upload({
          key,
          body: Buffer.from('test'),
          contentType: 'text/plain',
          contentLength: 4
        })
      }

      // Delete many
      const result = await provider.deleteMany(keys)
      expect(result.success).toBe(true)

      // Verify all deleted
      for (const key of keys) {
        const exists = await provider.exists(key)
        expect(exists).toBe(false)
      }
    })

    it('should generate presigned URL', async () => {
      if (shouldSkip) return

      const key = `${TEST_FILE_PREFIX}presigned-test-${Date.now()}.txt`
      uploadedKeys.push(key)

      // Upload file first
      await provider.upload({
        key,
        body: Buffer.from('test content'),
        contentType: 'text/plain',
        contentLength: 12
      })

      // Get presigned URL
      const url = await provider.getSignedUrl({
        key,
        operation: 'getObject',
        expiresIn: 3600
      })

      expect(url).toBeDefined()
      expect(url).toContain(key)
      expect(url).toContain('X-Amz-Algorithm')
      expect(url).toContain('X-Amz-Signature')
    })
  })

  describe('Image Processing Integration', () => {
    it('should upload and process image', async () => {
      if (shouldSkip) return

      // Create test image
      const imageBuffer = await sharp({
        create: {
          width: 500,
          height: 500,
          channels: 4,
          background: { r: 255, g: 100, b: 50, alpha: 1 }
        }
      })
        .png()
        .toBuffer()

      const key = `${TEST_FILE_PREFIX}image-${Date.now()}.png`
      uploadedKeys.push(key)

      // Upload
      const uploadResult = await provider.upload({
        key,
        body: imageBuffer,
        contentType: 'image/png',
        contentLength: imageBuffer.length
      })

      expect(uploadResult.success).toBe(true)

      // Verify
      const exists = await provider.exists(key)
      expect(exists).toBe(true)
    })

    it('should resize large image', async () => {
      if (shouldSkip) return

      // Create large image
      const largeImage = await sharp({
        create: {
          width: 3000,
          height: 3000,
          channels: 4,
          background: { r: 0, g: 255, b: 0, alpha: 1 }
        }
      })
        .png()
        .toBuffer()

      // Process image (will resize to max 2048)
      const processed = await processImage(largeImage, 'test-tenant-id')

      expect(processed).not.toBeNull()
      if (processed) {
        expect(processed.width).toBeLessThanOrEqual(2048)
        expect(processed.height).toBeLessThanOrEqual(2048)

        // Upload processed
        const key = `${TEST_FILE_PREFIX}processed-${Date.now()}.png`
        uploadedKeys.push(key)

        const uploadResult = await provider.upload({
          key,
          body: processed.buffer,
          contentType: processed.mimeType,
          contentLength: processed.buffer.length
        })

        expect(uploadResult.success).toBe(true)
      }
    })
  })

  describe('Error Handling', () => {
    it('should handle non-existent file gracefully', async () => {
      if (shouldSkip) return

      const exists = await provider.exists('non-existent-file.txt')
      expect(exists).toBe(false)

      const size = await provider.getObjectSize('non-existent-file.txt')
      expect(size).toBe(0)
    })

    it('should handle empty prefix list', async () => {
      if (shouldSkip) return

      const objects = await provider.listObjects('non-existent-prefix-12345/')
      expect(Array.isArray(objects)).toBe(true)
    })
  })
})
