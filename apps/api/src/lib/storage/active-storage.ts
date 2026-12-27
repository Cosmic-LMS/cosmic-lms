import path from 'path'
import { isCloudEditionActive } from '../edition'
import { paths } from '../paths'
import { getStorageService } from './storage-service'
import { prisma } from '../prisma'
import { checkStorageUpload, type PlanLimitDecision } from '../plan-limits'
import type { StorageProvider } from './providers/types'

export interface UploadFileOptions {
  fileName: string
  mimeType: string
  entityType: string
  entityId: string
  field: string
  uploadedBy?: string
}

export interface StoredFile {
  id: string
  key: string
  url: string
  fileName: string
  mimeType: string
  size: number
}

/**
 * The storage service this edition actually uses: the cloud region bucket
 * (STORAGE_DRIVER) in Cloud Edition, the tenant's own bucket in Community.
 *
 * Mirrors the factory in routes/upload.ts. Video routes used to build the
 * community StorageService directly, so in Cloud Edition deleting an S3 video
 * source looked for tenant storage settings that do not exist and left the
 * object (and its usage) behind.
 */
export interface ActiveStorageService {
  initProvider(): Promise<StorageProvider | null>
  uploadFile(
    file: Buffer,
    options: UploadFileOptions
  ): Promise<{ success: boolean; file?: any; error?: string }>
  deleteFile(fileId: string): Promise<{ success: boolean; error?: string }>
  objectKey?(options: { entityType: string; entityId: string; field: string; fileName: string }): string
}

export async function getActiveStorageService(tenantId: string): Promise<ActiveStorageService> {
  if (isCloudEditionActive()) {
    try {
      const cloudStorageModulePath = path.join(paths.CLOUD_STORAGE, 'index.ts')
      const { getCloudStorageService } = await import(cloudStorageModulePath)
      return getCloudStorageService(tenantId)
    } catch (error) {
      console.error('Failed to load cloud storage service, falling back to community:', error)
      return getStorageService(tenantId)
    }
  }
  return getStorageService(tenantId)
}

export type StoreFileResult =
  | { success: true; file: StoredFile }
  | { success: false; error: string; planLimit?: Extract<PlanLimitDecision, { allowed: false }> }

/**
 * Store a file that does not come through POST /upload (support attachments):
 * plan quota, the active bucket, and a storage_files row.
 *
 * The cloud service uploads and counts usage but leaves the row to its caller
 * (the community service writes it itself), and without the row neither
 * retention nor cleanup can find the file again.
 */
export async function storeTenantFile(
  tenantId: string,
  file: Buffer,
  options: UploadFileOptions
): Promise<StoreFileResult> {
  const quota = await checkStorageUpload({ tenantId, bytes: file.length, via: 'direct' })
  if (!quota.allowed) return { success: false, error: quota.message, planLimit: quota }

  const storage = await getActiveStorageService(tenantId)
  const result = await storage.uploadFile(file, options)
  if (!result.success || !result.file?.url) {
    return { success: false, error: result.error || 'Upload failed' }
  }
  if (!String(result.file.id).startsWith('cloud_')) return { success: true, file: result.file }

  const row = await prisma.storageFile.create({
    data: {
      tenantId,
      key: result.file.key,
      fileName: result.file.fileName,
      mimeType: result.file.mimeType,
      size: BigInt(result.file.size),
      entityType: options.entityType,
      entityId: options.entityId,
      field: options.field,
      uploadedBy: options.uploadedBy,
    },
  })
  return { success: true, file: { ...result.file, id: row.id } }
}
