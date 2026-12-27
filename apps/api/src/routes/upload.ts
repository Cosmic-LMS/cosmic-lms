import { Hono } from 'hono'
import path from 'path'
import { authMiddleware, requireAdmin } from '../middleware/auth'
import { UserContext } from '../types/hono'
import { getStorageService } from '../lib/storage/storage-service'
import { processImage, convertSvgToPng } from '../lib/storage/image-processor'
import { prisma } from '../lib/prisma'
import { isCloudEditionActive } from '../lib/edition'
import { paths } from '../lib/paths'
import { checkStorageUpload, planLimitResponse } from '../lib/plan-limits'

type UploadContext = { Variables: { user: UserContext } }

const upload = new Hono<UploadContext>()
upload.use('*', authMiddleware)

// Dynamic storage service factory - uses Cloud or Community edition
async function getActiveStorageService(tenantId: string) {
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

// File size limits by type
const MAX_FILE_SIZES = {
  image: 10 * 1024 * 1024, // 10MB
  video: 500 * 1024 * 1024, // 500MB
  document: 50 * 1024 * 1024, // 50MB
}

// Allowed MIME types
const ALLOWED_TYPES = {
  image: [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/svg+xml',
  ],
  video: ['video/mp4', 'video/webm', 'video/ogg'],
  document: ['application/pdf'],
}

const CONTENT_ENTITY_TYPES = new Set(['course', 'profession', 'lesson', 'content_block'])

// Upload file
upload.post('/', async (c) => {
  try {
    const user = c.get('user')
    const formData = await c.req.formData()

    const file = formData.get('file') as File | null
    const entityType = formData.get('entityType') as string
    const entityId = formData.get('entityId') as string
    const field = formData.get('field') as string

    if (!file) {
      return c.json({ error: 'No file provided' }, 400)
    }

    if (!entityType || !entityId || !field) {
      return c.json(
        { error: 'entityType, entityId, and field are required' },
        400
      )
    }

    // Validate file type
    const fileCategory = getFileCategory(file.type)
    if (!fileCategory) {
      return c.json({ error: `Unsupported file type: ${file.type}` }, 400)
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZES[fileCategory]) {
      return c.json(
        {
          error: `File too large. Maximum size for ${fileCategory}: ${
            MAX_FILE_SIZES[fileCategory] / 1024 / 1024
          }MB`,
        },
        400
      )
    }

    // Validate entity access
    const hasAccess = await validateEntityAccess(user, entityType, entityId)
    if (!hasAccess) {
      return c.json({ error: 'Access denied to entity' }, 403)
    }

    // Plan storage quota (no-op without a registered enforcer, i.e. Community).
    // Checked against the received size, before the costly image processing;
    // the stored size (and the usage counter) is the processed one.
    const quota = await checkStorageUpload({ tenantId: user.tenantId, bytes: file.size, via: 'direct' })
    if (!quota.allowed) {
      return planLimitResponse(c, quota)
    }

    const storageService = await getActiveStorageService(user.tenantId)

    // Process image if applicable
    let fileBuffer = Buffer.from(await file.arrayBuffer())
    let finalMimeType = file.type
    let finalFileName = file.name

    if (fileCategory === 'image') {
      if (file.type === 'image/svg+xml') {
        // Convert SVG to PNG for better compatibility (CORS, html2canvas, PDF generation)
        const converted = await convertSvgToPng(fileBuffer)
        if (!converted) {
          // Never store the raw SVG: served as image/svg+xml from the storage
          // domain it can run script (stored XSS).
          return c.json({ error: 'Could not process SVG image. Please upload PNG or JPEG.' }, 400)
        }
        fileBuffer = Buffer.from(converted.buffer)
        finalMimeType = converted.mimeType
        finalFileName = file.name.replace(/\.svg$/i, '.png')
      } else {
        const processed = await processImage(fileBuffer, user.tenantId)
        if (processed) {
          fileBuffer = Buffer.from(processed.buffer)
          finalMimeType = processed.mimeType
        }
      }
    }

    const result = await storageService.uploadFile(fileBuffer, {
      fileName: finalFileName,
      mimeType: finalMimeType,
      entityType,
      entityId,
      field,
      uploadedBy: user.userId,
    })

    if (!result.success) {
      console.error('[Upload] Storage upload failed:', result.error)
      return c.json({ error: result.error }, 500)
    }

    // Create StorageFile database record (cloud service doesn't create it)
    let fileRecord = result.file
    if (result.file.id.startsWith('cloud_')) {
      const storageFile = await prisma.storageFile.create({
        data: {
          tenantId: user.tenantId,
          key: result.file.key,
          fileName: result.file.fileName,
          mimeType: result.file.mimeType,
          size: BigInt(result.file.size),
          entityType,
          entityId,
          field,
          uploadedBy: user.userId,
        },
      })
      fileRecord = {
        id: storageFile.id,
        key: storageFile.key,
        url: result.file.url,
        fileName: storageFile.fileName,
        mimeType: storageFile.mimeType,
        size: Number(storageFile.size),
      }
    }

    // Update entity field with new URL and delete old file
    await updateEntityField(entityType, entityId, field, fileRecord.url, storageService)

    return c.json(
      {
        message: 'File uploaded successfully',
        file: fileRecord,
      },
      201
    )
  } catch (error) {
    console.error('Upload error:', error)
    return c.json({ error: 'Upload failed' }, 500)
  }
})

// Delete file
upload.delete('/:fileId', async (c) => {
  try {
    const user = c.get('user')
    const fileId = c.req.param('fileId')

    // Verify file exists and belongs to user's tenant
    const file = await prisma.storageFile.findUnique({
      where: { id: fileId },
    })

    if (!file) {
      return c.json({ error: 'File not found' }, 404)
    }

    if (file.tenantId !== user.tenantId) {
      return c.json({ error: 'Access denied' }, 403)
    }

    // Students may only delete files they uploaded themselves; course content
    // files (logos, block media) are managed by editors.
    const isEditor = user.roles.includes('admin') || user.roles.includes('teacher')
    if (!isEditor && file.uploadedBy !== user.userId) {
      return c.json({ error: 'Access denied' }, 403)
    }

    // Delete from storage (handles S3 deletion, variants, and database record)
    const storageService = await getActiveStorageService(user.tenantId)
    const result = await storageService.deleteFile(fileId)

    if (!result.success) {
      console.error('[Delete] Storage deletion failed:', result.error)
      return c.json({ error: result.error }, 500)
    }

    return c.json({ message: 'File deleted successfully' })
  } catch (error) {
    console.error('Delete error:', error)
    return c.json({ error: 'Delete failed' }, 500)
  }
})

// Get presigned upload URL (for large files)
upload.post('/presigned', async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { fileName, mimeType, entityType, entityId, field } = body

    if (!fileName || !mimeType || !entityType || !entityId || !field) {
      return c.json({ error: 'Missing required fields' }, 400)
    }

    // Validate entity access before generating upload URL
    const hasAccess = await validateEntityAccess(user, entityType, entityId)
    if (!hasAccess) {
      return c.json({ error: 'Access denied' }, 403)
    }

    const declaredSize = Number(body.size)
    const quota = await checkStorageUpload({
      tenantId: user.tenantId,
      bytes: Number.isFinite(declaredSize) && declaredSize > 0 ? declaredSize : 0,
      via: 'presigned',
    })
    if (!quota.allowed) {
      return planLimitResponse(c, quota)
    }

    const storageService = await getActiveStorageService(user.tenantId)
    const provider = await storageService.initProvider()

    if (!provider) {
      return c.json({ error: 'Storage not configured' }, 400)
    }

    const timestamp = Date.now()
    const sanitizedName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_')
    const key = `${entityType}/${entityId}/${field}/${timestamp}_${sanitizedName}`

    const uploadUrl = await provider.getSignedUrl({
      key,
      operation: 'putObject',
      expiresIn: 3600,
    })

    return c.json({
      uploadUrl,
      key,
      expiresIn: 3600,
    })
  } catch (error) {
    console.error('Presigned URL error:', error)
    return c.json({ error: 'Failed to generate upload URL' }, 500)
  }
})

// Check if storage is configured (for UI to know if upload is available)
upload.get('/status', async (c) => {
  const issues: string[] = []
  let isCloudEdition = false
  let cloudModuleLoaded = false
  let storageProviderInitialized = false

  try {
    const user = c.get('user')

    // Check edition
    isCloudEdition = isCloudEditionActive()

    if (isCloudEdition) {
      // Check if cloud module loaded
      try {
        const cloudStorageModulePath = path.join(paths.CLOUD_STORAGE, 'index.ts')
        await import(cloudStorageModulePath)
        cloudModuleLoaded = true
      } catch (error) {
        issues.push(`❌ Cloud module failed to load: ${error instanceof Error ? error.message : String(error)}`)
        console.error('[Upload Status] ❌ Cloud module load failed:', error)
        if (error instanceof Error && error.stack) {
          console.error('[Upload Status] Stack trace:', error.stack)
        }
      }
    }

    // Try to initialize storage service
    const storageService = await getActiveStorageService(user.tenantId)

    const provider = await storageService.initProvider()
    storageProviderInitialized = !!provider

    // Collect issues
    if (!provider) {
      if (isCloudEdition) {
        if (!cloudModuleLoaded) {
          issues.push('❌ Cloud module failed to load - check Prisma client generation')
        }
        // Check env vars
        const { env } = await import('../config/env.js')
        if (!env.cloud) {
          issues.push('❌ CLOUD_EDITION=true but cloud config missing')
        } else {
          if (!env.cloud.AWS_REGION) issues.push('❌ AWS_REGION not set in .env')
          if (!env.cloud.AWS_ACCESS_KEY_ID) issues.push('❌ AWS_ACCESS_KEY_ID not set in .env')
          if (!env.cloud.AWS_SECRET_ACCESS_KEY) issues.push('❌ AWS_SECRET_ACCESS_KEY not set in .env')
          if (!env.cloud.S3_BUCKET) issues.push('❌ S3_BUCKET not set in .env')
        }
      } else {
        issues.push('⚙️  Community Edition: S3 storage not configured')
        issues.push('ℹ️  Configure in Settings → Storage: endpoint, region, credentials, bucket')
      }
    }

    const configured = !!provider

    return c.json({
      configured,
      maxFileSizes: MAX_FILE_SIZES,
      allowedTypes: ALLOWED_TYPES,
      diagnostics: {
        isCloudEdition,
        cloudModuleLoaded,
        storageProviderInitialized,
        issues
      }
    })
  } catch (error) {
    console.error('[Upload Status] Error:', error)
    console.error('[Upload Status] Stack:', error instanceof Error ? error.stack : 'No stack')
    issues.push(error instanceof Error ? error.message : 'Unknown error')

    return c.json({
      configured: false,
      maxFileSizes: MAX_FILE_SIZES,
      allowedTypes: ALLOWED_TYPES,
      diagnostics: {
        isCloudEdition,
        cloudModuleLoaded,
        storageProviderInitialized,
        issues
      }
    })
  }
})

// Get files for entity
upload.get('/entity/:entityType/:entityId', async (c) => {
  try {
    const user = c.get('user')
    const entityType = c.req.param('entityType')
    const entityId = c.req.param('entityId')

    const files = await prisma.storageFile.findMany({
      where: {
        tenantId: user.tenantId,
        entityType,
        entityId,
      },
      orderBy: {
        createdAt: 'desc',
      },
    })

    return c.json({ files })
  } catch (error) {
    console.error('Error fetching files:', error)
    return c.json({ error: 'Failed to fetch files' }, 500)
  }
})

// Helper functions
function getFileCategory(
  mimeType: string
): 'image' | 'video' | 'document' | null {
  for (const [category, types] of Object.entries(ALLOWED_TYPES)) {
    if (types.includes(mimeType)) {
      return category as 'image' | 'video' | 'document'
    }
  }
  return null
}

async function validateEntityAccess(
  user: UserContext,
  entityType: string,
  entityId: string
): Promise<boolean> {
  // Validate that user has access to the entity they're uploading to.
  // Course/profession/lesson/content_block are course content: uploading
  // replaces their logo/icon/media URL, so it needs the same roles as the editor.
  const isEditor = user.roles.includes('admin') || user.roles.includes('teacher')
  if (CONTENT_ENTITY_TYPES.has(entityType) && !isEditor) {
    return false
  }
  try {
    switch (entityType) {
      case 'course': {
        const numericId = parseInt(entityId, 10)
        if (isNaN(numericId)) return false
        const course = await prisma.course.findFirst({
          where: { id: numericId, tenantId: user.tenantId },
        })
        return !!course
      }
      case 'profession': {
        const numericId = parseInt(entityId, 10)
        if (isNaN(numericId)) return false
        const profession = await prisma.profession.findFirst({
          where: { id: numericId, tenantId: user.tenantId },
        })
        return !!profession
      }
      case 'content_block': {
        const block = await prisma.contentBlock.findFirst({
          where: { id: entityId },
          include: {
            lesson: { include: { section: { include: { course: true } } } },
          },
        })
        return block?.lesson.section.course.tenantId === user.tenantId
      }
      case 'lesson': {
        const numericId = parseInt(entityId, 10)
        if (isNaN(numericId)) return false
        const lesson = await prisma.lesson.findFirst({
          where: { id: numericId },
          include: { section: { include: { course: true } } },
        })
        return lesson?.section.course.tenantId === user.tenantId
      }
      case 'assignment': {
        const assignment = await prisma.assignment.findFirst({
          where: { id: entityId },
          include: { student: true },
        })
        if (assignment?.student.tenantId !== user.tenantId) return false
        // Students may only attach to their own assignment
        return isEditor || assignment.studentId === user.userId
      }
      case 'user':
        // User can only upload their own avatar
        return entityId === user.userId
      case 'tenant':
        // Only admin can upload tenant icon, and only for their own tenant
        return entityId === user.tenantId && user.roles.includes('admin')
      default:
        return false
    }
  } catch {
    return false
  }
}

/**
 * Check if URL looks like a storage URL (S3, CloudFront, MinIO, R2, etc.)
 */
function isStorageUrl(url: string): boolean {
  const storagePatterns = [
    'cloudfront.net',
    's3.amazonaws.com',
    's3-', // s3-us-west-2.amazonaws.com
    '.r2.cloudflarestorage.com',
    '.digitaloceanspaces.com',
    'storage.googleapis.com',
    // MinIO and other self-hosted typically use custom domains
    // Check if it looks like an S3-style path
  ]

  try {
    const urlObj = new URL(url)
    return storagePatterns.some(pattern => urlObj.hostname.includes(pattern))
  } catch {
    return false
  }
}

/**
 * Extract S3 key from URL (supports CloudFront and S3 direct URLs)
 */
function extractKeyFromUrl(url: string | null): string | null {
  if (!url) return null

  try {
    // Remove protocol and domain
    const urlObj = new URL(url)
    // Get path without leading slash
    return urlObj.pathname.substring(1)
  } catch {
    // If URL parsing fails, assume it's already a key
    return url.startsWith('/') ? url.substring(1) : url
  }
}

async function updateEntityField(
  entityType: string,
  entityId: string,
  field: string,
  url: string,
  storageService?: any
): Promise<void> {
  try {
    let oldUrl: string | null = null

    switch (entityType) {
      case 'course':
        if (field === 'logoUrl') {
          const numericId = parseInt(entityId, 10)
          if (isNaN(numericId)) break

          const oldCourse = await prisma.course.findUnique({
            where: { id: numericId },
            select: { logoUrl: true },
          })
          oldUrl = oldCourse?.logoUrl || null

          await prisma.course.update({
            where: { id: numericId },
            data: { logoUrl: url },
          })
        }
        break
      case 'profession':
        if (field === 'iconPath') {
          const numericId = parseInt(entityId, 10)
          if (isNaN(numericId)) break

          const oldProfession = await prisma.profession.findUnique({
            where: { id: numericId },
            select: { iconPath: true },
          })
          oldUrl = oldProfession?.iconPath || null

          await prisma.profession.update({
            where: { id: numericId },
            data: { iconPath: url },
          })
        }
        break
      case 'content_block':
        if (field === 'mediaUrl') {
          const oldBlock = await prisma.contentBlock.findUnique({
            where: { id: entityId },
            select: { mediaUrl: true },
          })
          oldUrl = oldBlock?.mediaUrl || null

          await prisma.contentBlock.update({
            where: { id: entityId },
            data: { mediaUrl: url },
          })
        }
        break
      case 'user':
        if (field === 'avatarUrl') {
          // Try to update Staff first, then Student
          const staff = await prisma.staff.findUnique({
            where: { id: entityId },
            select: { id: true, avatarUrl: true },
          })

          if (staff) {
            oldUrl = staff.avatarUrl || null
            await prisma.staff.update({
              where: { id: entityId },
              data: { avatarUrl: url },
            })
          } else {
            const student = await prisma.student.findUnique({
              where: { id: entityId },
              select: { id: true, avatarUrl: true },
            })

            if (student) {
              oldUrl = student.avatarUrl || null
              await prisma.student.update({
                where: { id: entityId },
                data: { avatarUrl: url },
              })
            }
          }
        }
        break
      case 'tenant':
        if (field === 'schoolIcon') {
          const oldTenant = await prisma.tenant.findUnique({
            where: { id: entityId },
            select: { schoolIcon: true },
          })
          oldUrl = oldTenant?.schoolIcon || null

          await prisma.tenant.update({
            where: { id: entityId },
            data: { schoolIcon: url },
          })
        }
        break
      // assignment doesn't update URL field directly
    }

    // Delete old file from storage if it exists and looks like an S3/CDN URL
    if (oldUrl && storageService && isStorageUrl(oldUrl)) {
      const oldKey = extractKeyFromUrl(oldUrl)
      if (oldKey) {
        const provider = await storageService.initProvider()
        if (provider) {
          await provider.delete(oldKey).catch((err: Error) => {
            console.error('[updateEntityField] Failed to delete old file:', err)
          })
        }
      }
    }
  } catch (error) {
    console.error('Error updating entity field:', error)
  }
}

export default upload
