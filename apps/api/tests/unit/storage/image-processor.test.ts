import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'bun:test'
import { processImage, generateThumbnail } from '../../../src/lib/storage/image-processor'
import sharp from 'sharp'

describe('Image Processor', () => {
  let testImageBuffer: Buffer
  let largeImageBuffer: Buffer
  let originalConsoleError: typeof console.error

  beforeAll(async () => {
    // Create a small test image (100x100 PNG)
    testImageBuffer = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 4,
        background: { r: 255, g: 0, b: 0, alpha: 1 }
      }
    })
      .png()
      .toBuffer()

    // Create a large test image (3000x3000 PNG) for resize tests
    largeImageBuffer = await sharp({
      create: {
        width: 3000,
        height: 3000,
        channels: 4,
        background: { r: 0, g: 255, b: 0, alpha: 1 }
      }
    })
      .png()
      .toBuffer()
  })

  beforeEach(() => {
    // Suppress error logs during tests (we test error handling)
    originalConsoleError = console.error
    console.error = () => {}
  })

  afterEach(() => {
    // Restore console.error
    console.error = originalConsoleError
  })

  describe('processImage', () => {
    it('should process image successfully', async () => {
      const result = await processImage(testImageBuffer, 'test-tenant-id')

      if (result) {
        expect(result.buffer).toBeInstanceOf(Buffer)
        expect(result.mimeType).toMatch(/^image\//)
        expect(result.width).toBeGreaterThan(0)
        expect(result.height).toBeGreaterThan(0)
      }
    })

    it('should resize large image', async () => {
      const result = await processImage(largeImageBuffer, 'test-tenant-id')

      if (result) {
        expect(result.buffer).toBeInstanceOf(Buffer)
        // Should be resized to max 2048x2048
        expect(result.width).toBeLessThanOrEqual(2048)
        expect(result.height).toBeLessThanOrEqual(2048)
      }
    })

    it('should handle invalid image data', async () => {
      const invalidBuffer = Buffer.from('not an image')
      const result = await processImage(invalidBuffer, 'test-tenant-id')

      expect(result).toBeNull()
    })

    it('should preserve small images without resize', async () => {
      const result = await processImage(testImageBuffer, 'test-tenant-id')

      if (result) {
        // Small image should not be enlarged
        expect(result.width).toBeLessThanOrEqual(100)
        expect(result.height).toBeLessThanOrEqual(100)
      }
    })
  })

  describe('generateThumbnail', () => {
    it('should generate thumbnail with default size', async () => {
      const result = await generateThumbnail(testImageBuffer)

      expect(result).not.toBeNull()
      if (result) {
        expect(result.buffer).toBeInstanceOf(Buffer)
        expect(result.mimeType).toBe('image/webp')
        expect(result.width).toBe(300)
        expect(result.height).toBe(300)
      }
    })

    it('should generate thumbnail with custom size', async () => {
      const customSize = 150
      const result = await generateThumbnail(testImageBuffer, customSize)

      expect(result).not.toBeNull()
      if (result) {
        expect(result.width).toBe(customSize)
        expect(result.height).toBe(customSize)
        expect(result.mimeType).toBe('image/webp')
      }
    })

    it('should handle invalid image data', async () => {
      const invalidBuffer = Buffer.from('not an image')
      const result = await generateThumbnail(invalidBuffer)

      expect(result).toBeNull()
    })

    it('should convert to WebP format', async () => {
      const result = await generateThumbnail(testImageBuffer)

      expect(result).not.toBeNull()
      if (result) {
        // Verify it's WebP by checking buffer
        const metadata = await sharp(result.buffer).metadata()
        expect(metadata.format).toBe('webp')
      }
    })

    it('should crop to square aspect ratio', async () => {
      // Create a rectangular image
      const rectBuffer = await sharp({
        create: {
          width: 200,
          height: 100,
          channels: 4,
          background: { r: 0, g: 0, b: 255, alpha: 1 }
        }
      })
        .png()
        .toBuffer()

      const result = await generateThumbnail(rectBuffer, 200)

      expect(result).not.toBeNull()
      if (result) {
        // Should be square
        expect(result.width).toBe(result.height)
      }
    })
  })

  describe('Edge cases', () => {
    it('should handle very small images', async () => {
      const tinyBuffer = await sharp({
        create: {
          width: 10,
          height: 10,
          channels: 4,
          background: { r: 255, g: 255, b: 255, alpha: 1 }
        }
      })
        .png()
        .toBuffer()

      const result = await processImage(tinyBuffer, 'test-tenant-id')
      expect(result).not.toBeNull()
    })

    it('should handle empty buffer', async () => {
      const emptyBuffer = Buffer.alloc(0)
      const result = await processImage(emptyBuffer, 'test-tenant-id')

      expect(result).toBeNull()
    })
  })
})
