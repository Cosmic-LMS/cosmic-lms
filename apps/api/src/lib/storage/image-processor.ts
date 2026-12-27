import sharp from 'sharp'
import { prisma } from '../prisma'
import { parseTenantMetadata } from '../metadata'
import { isCloudEditionActive } from '../edition'

export interface ProcessedImage {
  buffer: Buffer
  mimeType: string
  width: number
  height: number
}

interface ImageProcessingOptionsEnabled {
  enabled: true
  maxWidth: number
  maxHeight: number
  quality: number
  generateWebp: boolean
  generateThumbnails: boolean
  thumbnailSize: number
}

interface ImageProcessingOptionsDisabled {
  enabled: false
}

type ImageProcessingOptions = ImageProcessingOptionsEnabled | ImageProcessingOptionsDisabled

const DEFAULT_CLOUD_OPTIONS: Omit<ImageProcessingOptionsEnabled, 'enabled'> = {
  maxWidth: 2048,
  maxHeight: 2048,
  quality: 85,
  generateWebp: true,
  generateThumbnails: true,
  thumbnailSize: 300,
}

export async function processImage(
  buffer: Buffer,
  tenantId: string
): Promise<ProcessedImage | null> {
  try {
    const options = await getImageProcessingOptions(tenantId)

    if (!options.enabled) {
      return null
    }

    const image = sharp(buffer)
    const metadata = await image.metadata()

    // Resize if needed
    let processed = image
    if (metadata.width && metadata.height) {
      if (
        metadata.width > options.maxWidth ||
        metadata.height > options.maxHeight
      ) {
        processed = processed.resize(options.maxWidth, options.maxHeight, {
          fit: 'inside',
          withoutEnlargement: true,
        })
      }
    }

    // Convert to WebP if enabled
    if (options.generateWebp) {
      processed = processed.webp({ quality: options.quality })
      const outputBuffer = await processed.toBuffer()
      const outputMetadata = await sharp(outputBuffer).metadata()

      return {
        buffer: outputBuffer,
        mimeType: 'image/webp',
        width: outputMetadata.width || 0,
        height: outputMetadata.height || 0,
      }
    }

    // Otherwise keep original format with optimization
    const outputBuffer = await processed.toBuffer()
    const outputMetadata = await sharp(outputBuffer).metadata()

    return {
      buffer: outputBuffer,
      mimeType: `image/${metadata.format}`,
      width: outputMetadata.width || 0,
      height: outputMetadata.height || 0,
    }
  } catch (error) {
    console.error('Image processing error:', error)
    return null
  }
}

export async function generateThumbnail(
  buffer: Buffer,
  size: number = 300
): Promise<ProcessedImage | null> {
  try {
    const image = sharp(buffer)
    const thumbnail = await image
      .resize(size, size, { fit: 'cover' })
      .webp({ quality: 80 })
      .toBuffer()

    return {
      buffer: thumbnail,
      mimeType: 'image/webp',
      width: size,
      height: size,
    }
  } catch (error) {
    console.error('Thumbnail generation error:', error)
    return null
  }
}

/**
 * Convert SVG to PNG for better compatibility (CORS, html2canvas, etc.)
 */
export async function convertSvgToPng(buffer: Buffer): Promise<ProcessedImage | null> {
  try {
    const pngBuffer = await sharp(buffer, { density: 300 }) // Higher density for quality
      .png()
      .toBuffer()

    const { width, height } = await sharp(pngBuffer).metadata()

    return {
      buffer: pngBuffer,
      mimeType: 'image/png',
      width: width || 0,
      height: height || 0,
    }
  } catch (error) {
    console.error('SVG to PNG conversion error:', error)
    return null
  }
}

async function getImageProcessingOptions(tenantId: string): Promise<ImageProcessingOptions> {
  // Cloud edition always uses processing
  if (isCloudEditionActive()) {
    return { enabled: true, ...DEFAULT_CLOUD_OPTIONS }
  }

  // Test environment: enable processing with defaults
  if (process.env.NODE_ENV === 'test') {
    return { enabled: true, ...DEFAULT_CLOUD_OPTIONS }
  }

  // Community edition checks tenant settings
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { metadata: true },
  })

  if (!tenant) {
    return { enabled: false }
  }

  const metadata = parseTenantMetadata(tenant.metadata)
  const imageProcessing = metadata.storage?.imageProcessing

  if (!imageProcessing?.enabled) {
    return { enabled: false }
  }

  return {
    enabled: true,
    maxWidth: imageProcessing.maxWidth || 2048,
    maxHeight: imageProcessing.maxHeight || 2048,
    quality: imageProcessing.quality || 85,
    generateWebp: imageProcessing.generateWebp ?? false,
    generateThumbnails: imageProcessing.generateThumbnails ?? false,
    thumbnailSize: imageProcessing.thumbnailSize || 300,
  }
}
