import { prisma } from '../prisma'
import { S3Provider } from './providers/s3-provider'
import type { StorageProvider } from './providers/types'
import { parseTenantMetadata } from '../metadata'
import { decrypt } from '../encryption'
import { env } from '../../config/env'

const STORAGE_KEY_PREFIX = 'cosmic-lms'

export class StorageService {
  private provider: StorageProvider | null = null
  private tenantId: string

  constructor(tenantId: string) {
    this.tenantId = tenantId
  }

  /**
   * Initialize storage provider for Community Edition
   * Cloud Edition has its own CloudStorageService
   */
  async initProvider(): Promise<StorageProvider | null> {
    if (this.provider) {
      return this.provider
    }

    // Community Edition: Use S3Provider with tenant config
    const tenant = await prisma.tenant.findUnique({
      where: { id: this.tenantId },
      select: { metadata: true },
    })

    if (!tenant) {
      console.error('Tenant not found:', this.tenantId)
      return null
    }

    const metadata = parseTenantMetadata(tenant.metadata)

    // If tenant has storage configured, use it (with decryption)
    if (metadata.storage) {
      if (!env.ENCRYPTION_KEY) {
        console.error('ENCRYPTION_KEY not set, cannot decrypt storage credentials')
        return null
      }

      try {
        const decryptedSecretKey = decrypt(
          metadata.storage.secretAccessKey,
          env.ENCRYPTION_KEY
        )

        this.provider = new S3Provider({
          ...metadata.storage,
          secretAccessKey: decryptedSecretKey,
        })

        return this.provider
      } catch (error) {
        console.error('Failed to initialize storage provider:', error)
        return null
      }
    }

    // Fallback to environment variables (for development/testing)
    const envConfig = {
      endpoint: process.env.S3_ENDPOINT || `https://s3.${process.env.AWS_REGION}.amazonaws.com`,
      region: process.env.AWS_REGION,
      bucket: process.env.S3_BUCKET,
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      publicUrl: process.env.CLOUDFRONT_URL,
    }

    if (envConfig.region && envConfig.bucket && envConfig.accessKeyId && envConfig.secretAccessKey) {
      this.provider = new S3Provider({
        endpoint: envConfig.endpoint,
        region: envConfig.region,
        bucket: envConfig.bucket,
        accessKeyId: envConfig.accessKeyId,
        secretAccessKey: envConfig.secretAccessKey,
        publicUrl: envConfig.publicUrl,
      })
      return this.provider
    }

    console.warn('Storage not configured for tenant:', this.tenantId)
    return null
  }

  /**
   * Object key for a new file, same layout uploadFile uses. Used by direct
   * (browser -> bucket) multipart uploads, which never pass the bytes through
   * uploadFile.
   */
  objectKey(options: { entityType: string; entityId: string; field: string; fileName: string }): string {
    const sanitizedName = options.fileName.replace(/[^a-zA-Z0-9.-]/g, '_')
    return `${STORAGE_KEY_PREFIX}/${options.entityType}/${options.entityId}/${options.field}/${Date.now()}_${sanitizedName}`
  }

  /**
   * Upload file with optional image processing
   */
  async uploadFile(
    file: Buffer,
    options: {
      fileName: string
      mimeType: string
      entityType: string
      entityId: string
      field: string
      uploadedBy?: string
    }
  ): Promise<{ success: boolean; file?: any; error?: string }> {
    const provider = await this.initProvider()
    if (!provider) {
      return { success: false, error: 'Storage provider not configured' }
    }

    // Generate unique key with prefix to keep LMS data organized in the bucket
    const timestamp = Date.now()
    const sanitizedName = options.fileName.replace(/[^a-zA-Z0-9.-]/g, '_')
    const key = `${STORAGE_KEY_PREFIX}/${options.entityType}/${options.entityId}/${options.field}/${timestamp}_${sanitizedName}`

    // Upload original
    const result = await provider.upload({
      key,
      body: file,
      contentType: options.mimeType,
      contentLength: file.length,
      metadata: {
        'x-entity-type': options.entityType,
        'x-entity-id': options.entityId,
        'x-field': options.field,
      },
    })

    if (!result.success) {
      return result
    }

    // Save to database
    const storageFile = await prisma.storageFile.create({
      data: {
        tenantId: this.tenantId,
        key,
        fileName: options.fileName,
        mimeType: options.mimeType,
        size: BigInt(file.length),
        entityType: options.entityType,
        entityId: options.entityId,
        field: options.field,
        uploadedBy: options.uploadedBy,
      },
    })

    return {
      success: true,
      file: {
        id: storageFile.id,
        key: storageFile.key,
        url: result.url,
        fileName: storageFile.fileName,
        mimeType: storageFile.mimeType,
        size: Number(storageFile.size),
      },
    }
  }

  /**
   * Delete file
   */
  async deleteFile(fileId: string): Promise<{ success: boolean; error?: string }> {
    const provider = await this.initProvider()
    if (!provider) {
      return { success: false, error: 'Storage provider not configured' }
    }

    const file = await prisma.storageFile.findFirst({
      where: { id: fileId, tenantId: this.tenantId },
    })

    if (!file) {
      return { success: false, error: 'File not found' }
    }

    // Delete from S3
    const result = await provider.delete(file.key)
    if (!result.success) {
      return result
    }

    // Delete variants if any
    if (file.variants && typeof file.variants === 'object') {
      const variants = file.variants as Record<string, string>
      await Promise.all(
        Object.values(variants).map((variantKey) => provider.delete(variantKey))
      )
    }

    // Delete from database
    await prisma.storageFile.delete({ where: { id: fileId } })

    return { success: true }
  }

  /**
   * Get signed URL for file access
   */
  async getSignedUrl(key: string, expiresIn = 3600): Promise<string | null> {
    const provider = await this.initProvider()
    if (!provider) {
      return null
    }

    return provider.getSignedUrl({ key, expiresIn, operation: 'getObject' })
  }
}

/**
 * Get StorageService instance for a tenant
 */
export function getStorageService(tenantId: string): StorageService {
  return new StorageService(tenantId)
}
