/**
 * Video API Routes
 *
 * Handles video hosting operations (Bunny Stream integration)
 */

import { Hono } from 'hono'
import { Prisma } from '@prisma/client'
import { authMiddleware, requireAdmin } from '../middleware/auth'
import { UserContext } from '../types/hono'
import { getVideoService, getActiveVideoService } from '../lib/video'
import type { VideoMeta, VideoSource, VideoSourceKind } from '../lib/video/providers/types'
import { getActiveStorageService } from '../lib/storage/active-storage'
import { partLength, supportsMultipart } from '../lib/storage/providers/s3-multipart'
import {
  VIDEO_SOURCE_FIELD,
  planDirectUpload,
  signUploadToken,
  validateCompletedParts,
  validateInitRequest,
  validatePartNumbers,
  verifyUploadToken,
  MAX_DIRECT_VIDEO_BYTES,
} from '../lib/video/direct-upload'
import { BunnyStreamProvider } from '../lib/video/providers/bunny-provider'
import { prisma } from '../lib/prisma'
import { env } from '../config/env'
import { parseTenantMetadata, updateTenantMetadata } from '../lib/metadata'
import { encrypt, decrypt } from '../lib/encryption'
import { verifyBunnySignature } from '../lib/video/bunny-webhook'
import { checkStorageUpload, planLimitResponse } from '../lib/plan-limits'

function newSourceId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

/**
 * Find the read-only API key Bunny signs this library's webhooks with.
 *
 * Libraries provisioned before signature verification existed only stored the
 * write key, so fall back to asking the account API once and cache the answer
 * in tenant metadata. Without that backfill every such library would keep
 * rejecting its own webhooks until someone re-provisioned it by hand.
 */
async function getLibrarySigningKey(libraryId: string): Promise<string | null> {
  if (!env.ENCRYPTION_KEY) {
    console.error('[video/webhook/bunny] ENCRYPTION_KEY not set, cannot read Bunny credentials')
    return null
  }

  const tenants = await prisma.$queryRaw<{ id: string; metadata: Prisma.JsonValue }[]>`
    SELECT id, metadata FROM tenants
    WHERE metadata->'bunny'->>'libraryId' = ${libraryId}
    LIMIT 1
  `

  const tenant = tenants[0]
  if (!tenant) return null

  const metadata = parseTenantMetadata(tenant.metadata)
  if (!metadata.bunny) return null

  if (metadata.bunny.readOnlyApiKey) {
    try {
      return decrypt(metadata.bunny.readOnlyApiKey, env.ENCRYPTION_KEY)
    } catch (error) {
      console.error('[video/webhook/bunny] Failed to decrypt read-only key:', error)
      return null
    }
  }

  const accountApiKey = env.cloud?.BUNNY_ACCOUNT_API_KEY || process.env.BUNNY_ACCOUNT_API_KEY
  if (!accountApiKey) {
    console.warn(
      '[video/webhook/bunny] Library has no stored read-only key and no account key to fetch one'
    )
    return null
  }

  const keys = await BunnyStreamProvider.getLibraryKeys(accountApiKey, libraryId)
  if (!keys?.readOnlyApiKey) return null

  await prisma.tenant.update({
    where: { id: tenant.id },
    data: {
      metadata: updateTenantMetadata(tenant.metadata, {
        bunny: {
          ...metadata.bunny,
          readOnlyApiKey: encrypt(keys.readOnlyApiKey, env.ENCRYPTION_KEY),
        },
      }) as Prisma.InputJsonValue,
    },
  })
  console.log('[video/webhook/bunny] Backfilled read-only key for library', libraryId)

  return keys.readOnlyApiKey
}

async function loadLessonForUser(lessonId: number, tenantId: string) {
  const lesson = await prisma.lesson.findFirst({
    where: { id: lessonId },
    include: { section: { include: { course: { select: { tenantId: true } } } } },
  })
  if (!lesson || lesson.section.course.tenantId !== tenantId) return null
  return lesson
}

function asMeta(meta: unknown): VideoMeta {
  return (meta && typeof meta === 'object' ? (meta as VideoMeta) : {}) as VideoMeta
}

function getSources(meta: VideoMeta): VideoSource[] {
  return Array.isArray(meta.sources) ? meta.sources : []
}

/**
 * Infer source kind from URL using only universal/public provider patterns.
 * Bunny: *.b-cdn.net. S3: *.amazonaws.com, hostname starting with `s3.`.
 * YouTube/Vimeo by domain. Everything else: external.
 */
function inferKind(url: string): VideoSourceKind {
  let host = ''
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    host = ''
  }
  if (/youtube\.com|youtu\.be/i.test(url)) return 'youtube'
  if (/vimeo\.com/i.test(url)) return 'vimeo'
  if (host.endsWith('.b-cdn.net')) return 'bunny'
  if (host.endsWith('.amazonaws.com') || host.startsWith('s3.')) return 's3'
  return 'external'
}

/**
 * Seed `sources` from legacy `videoUrl`/`bunnyVideoId` when the array is empty.
 * Ensures additions don't accidentally promote the new source over the existing video.
 */
function ensureSeededSources(
  meta: VideoMeta,
  legacyVideoUrl: string | null
): { meta: VideoMeta; sources: VideoSource[] } {
  const existing = getSources(meta)
  if (existing.length > 0) return { meta, sources: existing }
  const url = legacyVideoUrl ?? ''
  if (!url) return { meta, sources: [] }
  const seeded: VideoSource = meta.bunnyVideoId
    ? {
        id: newSourceId(),
        kind: 'bunny',
        url,
        bunnyVideoId: meta.bunnyVideoId,
        posterUrl: meta.poster,
      }
    : {
        id: newSourceId(),
        kind: inferKind(url),
        url,
      }
  return { meta: { ...meta, sources: [seeded] }, sources: [seeded] }
}

/** Append a source to the lesson (seeding legacy videoUrl first) and persist. */
async function appendLessonSource(
  lesson: { id: number; videoMeta: unknown; videoUrl: string | null },
  source: VideoSource
): Promise<VideoSource[]> {
  const seeded = ensureSeededSources(asMeta(lesson.videoMeta), lesson.videoUrl)
  const nextSources = [...seeded.sources, source]
  const nextMeta: VideoMeta = { ...seeded.meta, sources: nextSources }
  await prisma.lesson.update({
    where: { id: lesson.id },
    data: {
      videoUrl: nextSources[0]!.url,
      videoMeta: nextMeta as any,
    },
  })
  return nextSources
}

type VideoContext = { Variables: { user: UserContext } }

const video = new Hono<VideoContext>()

// Bunny's callbacks carry no session — they authenticate with a signature over
// the body instead. Behind authMiddleware the webhook answered 401 before its
// handler ever ran, which is why encoding callbacks appeared to work in code
// review and never worked in practice. Everything else here still needs a user.
video.use('*', async (c, next) => {
  if (c.req.path.endsWith('/video/webhook/bunny')) return next()
  return authMiddleware(c, next)
})

/**
 * GET /video/status
 * Check if video hosting is configured for the tenant
 */
video.get('/status', async (c) => {
  try {
    const user = c.get('user')
    const videoService = await getActiveVideoService(user.tenantId)

    const configured = await videoService.isConfigured()
    const provider = configured ? await videoService.getProviderName() : null

    return c.json({
      configured,
      provider,
      maxFileSize: 10 * 1024 * 1024 * 1024, // 10GB for video via TUS
    })
  } catch (error) {
    console.error('[video/status] Error:', error)
    return c.json({ error: 'Failed to check video status' }, 500)
  }
})

/**
 * POST /video/create
 * Create a video placeholder and get TUS upload endpoint
 */
video.post('/create', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { title, lessonId } = body

    if (!title) {
      return c.json({ error: 'Title is required' }, 400)
    }

    // Validate lesson access if provided
    if (lessonId) {
      const lesson = await prisma.lesson.findFirst({
        where: { id: lessonId },
        include: {
          section: {
            include: {
              course: {
                select: { tenantId: true },
              },
            },
          },
        },
      })

      if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
        return c.json({ error: 'Lesson not found or access denied' }, 404)
      }
    }

    // Video counts toward plan storage. The size of a resumable upload is not
    // known here, so this only stops a tenant that is already at its limit.
    const quota = await checkStorageUpload({ tenantId: user.tenantId, bytes: 0, via: 'video' })
    if (!quota.allowed) {
      return planLimitResponse(c, quota)
    }

    const videoService = await getActiveVideoService(user.tenantId)
    const result = await videoService.createVideoUpload(title)

    if (!result.success) {
      return c.json({ error: result.error || 'Failed to create video' }, 400)
    }

    // Get TUS authentication headers
    const tusHeaders = await videoService.getTusUploadHeaders(result.videoId!)

    return c.json({
      videoId: result.videoId,
      tusEndpoint: result.tusEndpoint,
      tusHeaders,
      lessonId,
    })
  } catch (error) {
    console.error('[video/create] Error:', error)
    return c.json({ error: 'Failed to create video' }, 500)
  }
})

/**
 * GET /video/:videoId/status
 * Get video encoding/processing status
 */
video.get('/:videoId/status', async (c) => {
  try {
    const user = c.get('user')
    const videoId = c.req.param('videoId')

    // Verify video belongs to tenant by checking lesson ownership
    const lesson = await prisma.$queryRaw<{ id: number }[]>`
      SELECT l.id FROM lessons l
      JOIN sections s ON l.section_id = s.id
      JOIN courses c ON s.course_id = c.id
      WHERE l.video_meta->>'bunnyVideoId' = ${videoId}
        AND c.tenant_id = ${user.tenantId}::uuid
      LIMIT 1
    `

    if (lesson.length === 0) {
      return c.json({ error: 'Video not found or access denied' }, 404)
    }

    const videoService = await getActiveVideoService(user.tenantId)
    const status = await videoService.getVideoStatus(videoId)

    if (!status) {
      return c.json({ error: 'Video not found or provider not configured' }, 404)
    }

    return c.json({ status })
  } catch (error) {
    console.error('[video/:videoId/status] Error:', error)
    return c.json({ error: 'Failed to get video status' }, 500)
  }
})

/**
 * DELETE /video/:videoId
 * Delete a video from the provider
 */
video.delete('/:videoId', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const videoId = c.req.param('videoId')
    const { lessonId } = await c.req.json().catch(() => ({}))

    // If lessonId provided, verify access and remove bunny source from lesson
    if (lessonId) {
      const lid = parseInt(lessonId, 10)
      const lesson = await loadLessonForUser(lid, user.tenantId)
      if (!lesson) {
        return c.json({ error: 'Lesson not found or access denied' }, 404)
      }

      const meta = asMeta(lesson.videoMeta)
      const remaining = getSources(meta).filter(s => s.bunnyVideoId !== videoId)

      if (remaining.length === 0) {
        await prisma.lesson.update({
          where: { id: lid },
          data: {
            videoUrl: null,
            videoMeta: Prisma.DbNull,
            durationSec: null,
            transcript: Prisma.DbNull,
          },
        })
      } else {
        const nextMeta: VideoMeta = {
          ...meta,
          bunnyVideoId: undefined,
          isHosted: remaining[0]!.kind === 'bunny',
          encodingStatus: undefined,
          encodingProgress: undefined,
          storageSize: undefined,
          sources: remaining,
        }
        await prisma.lesson.update({
          where: { id: lid },
          data: {
            videoUrl: remaining[0]!.url,
            videoMeta: nextMeta as any,
          },
        })
      }
    }

    const videoService = await getActiveVideoService(user.tenantId)
    const result = await videoService.deleteVideo(videoId)

    if (!result.success) {
      return c.json({ error: result.error || 'Failed to delete video' }, 400)
    }

    return c.json({ message: 'Video deleted successfully' })
  } catch (error) {
    console.error('[video/:videoId] DELETE Error:', error)
    return c.json({ error: 'Failed to delete video' }, 500)
  }
})

/**
 * POST /video/:videoId/complete
 * Called after TUS upload completes to update lesson with video info
 */
video.post('/:videoId/complete', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const videoId = c.req.param('videoId')
    const body = await c.req.json()
    const { lessonId } = body

    if (!lessonId) {
      return c.json({ error: 'lessonId is required' }, 400)
    }

    // Validate lesson access
    const lesson = await prisma.lesson.findFirst({
      where: { id: parseInt(lessonId, 10) },
      include: {
        section: {
          include: {
            course: {
              select: { tenantId: true },
            },
          },
        },
      },
    })

    if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Lesson not found or access denied' }, 404)
    }

    const videoService = await getActiveVideoService(user.tenantId)

    // Get video status (may still be encoding)
    const status = await videoService.getVideoStatus(videoId)
    if (!status) {
      return c.json({ error: 'Video not found' }, 404)
    }

    // Get playback URL (even if still encoding)
    const hlsUrl = await videoService.getPlaybackUrl(videoId)
    const thumbnailUrl = await videoService.getThumbnailUrl(videoId)

    // Upsert bunny source while preserving existing sources
    const prevMeta = asMeta(lesson.videoMeta)
    const prevSources = getSources(prevMeta)
    const existing = prevSources.find(s => s.bunnyVideoId === videoId)
    const bunnySource: VideoSource = {
      id: existing?.id ?? newSourceId(),
      kind: 'bunny',
      url: hlsUrl ?? existing?.url ?? '',
      bunnyVideoId: videoId,
      posterUrl: thumbnailUrl ?? undefined,
      label: existing?.label,
    }
    const others = prevSources.filter(s => s.bunnyVideoId !== videoId)
    const sources: VideoSource[] = prevSources.length === 0 ? [bunnySource] : [bunnySource, ...others]

    const nextMeta: VideoMeta = {
      ...prevMeta,
      bunnyVideoId: videoId,
      isHosted: true,
      encodingStatus: status.status === 'finished' ? 'ready' : 'processing',
      encodingProgress: status.progress,
      duration: status.duration,
      storageSize: status.storageSize,
      poster: thumbnailUrl ?? undefined,
      sources,
    }

    await prisma.lesson.update({
      where: { id: parseInt(lessonId, 10) },
      data: {
        videoUrl: sources[0]!.url,
        videoMeta: nextMeta as any,
        durationSec: status.duration || null,
        transcript: Prisma.DbNull,
      },
    })

    // Track video storage for Cloud Edition (only when encoding is finished)
    if (status.status === 'finished' && status.storageSize) {
      try {
        // CloudVideoService has trackVideoUpload method
        if ('trackVideoUpload' in videoService) {
          await (videoService as any).trackVideoUpload(videoId, status.storageSize)
        }
      } catch (trackError) {
        console.warn('[video/:videoId/complete] Failed to track video usage:', trackError)
      }
    }

    return c.json({
      message: 'Video linked to lesson',
      status: status.status,
      hlsUrl,
      thumbnailUrl,
    })
  } catch (error) {
    console.error('[video/:videoId/complete] Error:', error)
    return c.json({ error: 'Failed to complete video upload' }, 500)
  }
})

/**
 * POST /video/webhook/bunny
 * Webhook endpoint for Bunny Stream encoding notifications
 *
 * Security: Bunny signs the request rather than sending a shared secret — the
 * library webhook config accepts a URL and nothing else, so custom headers are
 * not an option. X-BunnyStream-Signature is an HMAC-SHA256 of the raw body,
 * keyed with that library's read-only API key.
 *
 * The URL is set automatically when a library is provisioned; existing
 * libraries need BunnyStreamProvider.setWebhookUrl once.
 */
video.post('/webhook/bunny', async (c) => {
  try {
    // Limit request body size (16KB should be enough for webhook payload)
    const contentLength = parseInt(c.req.header('content-length') || '0', 10)
    if (contentLength > 16 * 1024) {
      console.warn('[video/webhook/bunny] Request body too large:', contentLength)
      return c.json({ error: 'Payload too large' }, 413)
    }

    // The signature covers the exact bytes Bunny sent. Parsing and
    // re-serialising would change them, so read the raw body first and parse
    // only after the signature checks out.
    const rawBody = await c.req.text()
    const signature = c.req.header('X-BunnyStream-Signature')

    if (!signature) {
      console.warn('[video/webhook/bunny] Missing X-BunnyStream-Signature')
      return c.json({ error: 'Unauthorized' }, 401)
    }

    let payload: { VideoLibraryId?: number | string; VideoGuid?: string; Status?: number }
    try {
      payload = JSON.parse(rawBody)
    } catch {
      return c.json({ error: 'Invalid JSON' }, 400)
    }

    const { VideoLibraryId, VideoGuid, Status } = payload

    if (!VideoLibraryId || !VideoGuid) {
      return c.json({ error: 'Missing VideoLibraryId or VideoGuid' }, 400)
    }

    const signingKey = await getLibrarySigningKey(String(VideoLibraryId))
    if (!signingKey) {
      console.warn('[video/webhook/bunny] No signing key for library:', VideoLibraryId)
      return c.json({ error: 'Unknown library' }, 401)
    }

    if (!verifyBunnySignature(rawBody, signature, signingKey)) {
      console.warn('[video/webhook/bunny] Signature mismatch for library:', VideoLibraryId)
      return c.json({ error: 'Unauthorized' }, 401)
    }

    console.log('[video/webhook/bunny] Received:', { VideoLibraryId, VideoGuid, Status })

    // 3 = Finished (all resolutions), 4 = a resolution finished and the video
    // is already playable. Both are worth reflecting; the update is idempotent,
    // so being called twice costs nothing. Everything else (queued, encoding,
    // failures, caption events) needs no lesson change.
    if (Status !== 3 && Status !== 4) {
      return c.json({ received: true })
    }

    // Find lesson with this video ID
    // Search in videoMeta JSON field
    const lessons = await prisma.$queryRaw<{ id: number; tenant_id: string }[]>`
      SELECT l.id, c.tenant_id
      FROM lessons l
      JOIN sections s ON l.section_id = s.id
      JOIN courses c ON s.course_id = c.id
      WHERE l.video_meta->>'bunnyVideoId' = ${VideoGuid}
    `

    if (lessons.length === 0) {
      console.log('[video/webhook/bunny] No lesson found for video:', VideoGuid)
      return c.json({ received: true, message: 'No lesson found' })
    }

    for (const lesson of lessons) {
      const videoService = await getActiveVideoService(lesson.tenant_id)
      const status = await videoService.getVideoStatus(VideoGuid)

      if (status) {
        await videoService.updateLessonVideo(lesson.id, VideoGuid, status)
        console.log('[video/webhook/bunny] Updated lesson:', lesson.id)
      }
    }

    return c.json({ received: true, message: 'Lessons updated' })
  } catch (error) {
    console.error('[video/webhook/bunny] Error:', error)
    return c.json({ error: 'Webhook processing failed' }, 500)
  }
})

/**
 * Direct video uploads (browser -> bucket, S3 multipart).
 *
 * The only way to put large lesson videos into S3 storage: the bytes never
 * pass through the API. Works with any S3-compatible bucket (Timeweb in the
 * RU region, the school's own bucket in Community Edition). The bucket needs
 * CORS allowing PUT from the web origin and exposing ETag.
 *
 *   POST /video/uploads           { lessonId, fileName, mimeType, size } -> { uploadToken, partSize, partCount }
 *   POST /video/uploads/parts     { uploadToken, partNumbers }           -> { urls: [{ partNumber, url }] }
 *   POST /video/uploads/complete  { uploadToken, parts, label? }         -> { source, sources, file }
 *   POST /video/uploads/abort     { uploadToken }
 */
video.post('/uploads', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const parsed = validateInitRequest(await c.req.json().catch(() => null))
    if (!parsed.ok) return c.json({ error: parsed.error }, 400)
    const { lessonId, fileName, mimeType, size } = parsed.value

    const lesson = await loadLessonForUser(lessonId, user.tenantId)
    if (!lesson) return c.json({ error: 'Lesson not found or access denied' }, 404)

    const quota = await checkStorageUpload({ tenantId: user.tenantId, bytes: size, via: 'direct' })
    if (!quota.allowed) return planLimitResponse(c, quota)

    const storage = await getActiveStorageService(user.tenantId)
    const provider = await storage.initProvider()
    if (!provider) {
      return c.json({ error: 'Storage not configured', code: 'STORAGE_NOT_CONFIGURED' }, 400)
    }
    if (!supportsMultipart(provider)) {
      return c.json({ error: 'Storage does not support direct uploads', code: 'MULTIPART_UNSUPPORTED' }, 501)
    }

    const keyOptions = {
      entityType: 'lesson',
      entityId: String(lessonId),
      field: VIDEO_SOURCE_FIELD,
      fileName,
    }
    const relativeKey =
      storage.objectKey?.(keyOptions) ??
      `lesson/${lessonId}/${VIDEO_SOURCE_FIELD}/${Date.now()}_${fileName.replace(/[^a-zA-Z0-9.-]/g, '_')}`

    const { partSize, partCount } = planDirectUpload(size)
    const { key, uploadId } = await provider.createMultipartUpload({
      key: relativeKey,
      contentType: mimeType,
      metadata: { 'x-entity-type': 'lesson', 'x-entity-id': String(lessonId), 'x-field': VIDEO_SOURCE_FIELD },
    })

    const uploadToken = signUploadToken(
      { tenantId: user.tenantId, lessonId, key, uploadId, mimeType, fileName, size, partSize, partCount },
      env.JWT_SECRET
    )
    return c.json({ uploadToken, partSize, partCount })
  } catch (error) {
    console.error('[video/uploads] init error:', error)
    return c.json({ error: 'Failed to start upload' }, 500)
  }
})

video.post('/uploads/parts', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json().catch(() => ({}))
    const claims = verifyUploadToken(body?.uploadToken, env.JWT_SECRET, user.tenantId)
    if (!claims) return c.json({ error: 'Invalid or expired upload token' }, 401)

    const nums = validatePartNumbers(body?.partNumbers, claims.partCount)
    if (!nums.ok) return c.json({ error: nums.error }, 400)

    const storage = await getActiveStorageService(user.tenantId)
    const provider = await storage.initProvider()
    if (!supportsMultipart(provider)) {
      return c.json({ error: 'Storage does not support direct uploads', code: 'MULTIPART_UNSUPPORTED' }, 501)
    }

    const urls = await provider.getMultipartPartUrls({
      key: claims.key,
      uploadId: claims.uploadId,
      partNumbers: nums.value,
      expiresIn: 3600,
      contentLengths: Object.fromEntries(
        nums.value.map((n) => [n, partLength(claims.size, claims.partSize, n)])
      ),
    })
    return c.json({ urls })
  } catch (error) {
    console.error('[video/uploads/parts] error:', error)
    return c.json({ error: 'Failed to sign upload parts' }, 500)
  }
})

video.post('/uploads/complete', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json().catch(() => ({}))
    const claims = verifyUploadToken(body?.uploadToken, env.JWT_SECRET, user.tenantId)
    if (!claims) return c.json({ error: 'Invalid or expired upload token' }, 401)

    const parts = validateCompletedParts(body?.parts, claims.partCount)
    if (!parts.ok) return c.json({ error: parts.error }, 400)

    const lesson = await loadLessonForUser(claims.lessonId, user.tenantId)
    if (!lesson) return c.json({ error: 'Lesson not found or access denied' }, 404)

    const storage = await getActiveStorageService(user.tenantId)
    const provider = await storage.initProvider()
    if (!supportsMultipart(provider)) {
      return c.json({ error: 'Storage does not support direct uploads', code: 'MULTIPART_UNSUPPORTED' }, 501)
    }

    let stored: { key: string; url: string; size: number }
    try {
      stored = await provider.completeMultipartUpload({
        key: claims.key,
        uploadId: claims.uploadId,
        parts: parts.value,
      })
    } catch (error) {
      console.error('[video/uploads/complete] storage rejected completion:', error)
      return c.json({ error: 'Storage rejected the upload. Please try again.' }, 502)
    }

    // The browser chose the bytes; enforce on what was stored. Part URLs bind
    // Content-Length, so a mismatch means a store that ignored it: never let
    // the stored file exceed the size the quota was checked against.
    if (stored.size > MAX_DIRECT_VIDEO_BYTES || stored.size > claims.size) {
      await provider.delete(stored.key).catch(() => {})
      return c.json({ error: 'File too large' }, 400)
    }

    const storageFile = await prisma.storageFile.create({
      data: {
        tenantId: user.tenantId,
        key: stored.key,
        fileName: claims.fileName,
        mimeType: claims.mimeType,
        size: BigInt(stored.size),
        entityType: 'lesson',
        entityId: String(claims.lessonId),
        field: VIDEO_SOURCE_FIELD,
        uploadedBy: user.userId,
      },
    })

    const source: VideoSource = {
      id: newSourceId(),
      kind: 's3',
      url: stored.url,
      storageFileId: storageFile.id,
      label: typeof body?.label === 'string' && body.label.trim() ? body.label.trim() : claims.fileName,
    }
    const sources = await appendLessonSource(lesson, source)

    return c.json({
      source,
      sources,
      file: {
        id: storageFile.id,
        key: storageFile.key,
        url: stored.url,
        fileName: storageFile.fileName,
        mimeType: storageFile.mimeType,
        size: stored.size,
      },
    })
  } catch (error) {
    console.error('[video/uploads/complete] error:', error)
    return c.json({ error: 'Failed to complete upload' }, 500)
  }
})

video.post('/uploads/abort', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json().catch(() => ({}))
    const claims = verifyUploadToken(body?.uploadToken, env.JWT_SECRET, user.tenantId)
    if (!claims) return c.json({ error: 'Invalid or expired upload token' }, 401)

    const storage = await getActiveStorageService(user.tenantId)
    const provider = await storage.initProvider()
    if (supportsMultipart(provider)) {
      await provider
        .abortMultipartUpload({ key: claims.key, uploadId: claims.uploadId })
        .catch((err) => console.warn('[video/uploads/abort] abort failed:', err))
    }
    return c.json({ aborted: true })
  } catch (error) {
    console.error('[video/uploads/abort] error:', error)
    return c.json({ error: 'Failed to abort upload' }, 500)
  }
})

/**
 * POST /video/sources/s3
 * Append an S3-hosted mp4 source to a lesson's videoMeta.sources.
 * Body: { lessonId, url, storageFileId, label?, posterUrl? }
 */
video.post('/sources/s3', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { lessonId, url, storageFileId, label, posterUrl } = body

    if (!lessonId || !url || !storageFileId) {
      return c.json({ error: 'lessonId, url, storageFileId required' }, 400)
    }

    const lid = parseInt(lessonId, 10)
    const lesson = await loadLessonForUser(lid, user.tenantId)
    if (!lesson) {
      return c.json({ error: 'Lesson not found or access denied' }, 404)
    }

    const newSource: VideoSource = {
      id: newSourceId(),
      kind: 's3',
      url,
      storageFileId,
      label: typeof label === 'string' ? label : undefined,
      posterUrl: typeof posterUrl === 'string' ? posterUrl : undefined,
    }
    const nextSources = await appendLessonSource(lesson, newSource)

    return c.json({ source: newSource, sources: nextSources })
  } catch (error) {
    console.error('[video/sources/s3] Error:', error)
    return c.json({ error: 'Failed to add S3 source' }, 500)
  }
})

/**
 * POST /video/sources/external
 * Append an external (youtube/vimeo/direct) URL source.
 * Body: { lessonId, url, label?, kind? (defaults inferred) }
 */
video.post('/sources/external', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { lessonId, url, label } = body
    let { kind } = body as { kind?: VideoSourceKind }

    if (!lessonId || !url) {
      return c.json({ error: 'lessonId, url required' }, 400)
    }

    if (!kind) kind = inferKind(url)

    const lid = parseInt(lessonId, 10)
    const lesson = await loadLessonForUser(lid, user.tenantId)
    if (!lesson) {
      return c.json({ error: 'Lesson not found or access denied' }, 404)
    }

    const seeded = ensureSeededSources(asMeta(lesson.videoMeta), lesson.videoUrl)
    const newSource: VideoSource = {
      id: newSourceId(),
      kind,
      url,
      label: typeof label === 'string' ? label : undefined,
    }
    const nextSources = [...seeded.sources, newSource]
    const nextMeta: VideoMeta = { ...seeded.meta, sources: nextSources }

    await prisma.lesson.update({
      where: { id: lid },
      data: {
        videoUrl: nextSources[0]!.url,
        videoMeta: nextMeta as any,
      },
    })

    return c.json({ source: newSource, sources: nextSources })
  } catch (error) {
    console.error('[video/sources/external] Error:', error)
    return c.json({ error: 'Failed to add external source' }, 500)
  }
})

/**
 * PATCH /video/sources/order
 * Reorder sources. Body: { lessonId, ids: string[] }
 */
video.patch('/sources/order', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { lessonId, ids } = body as { lessonId?: number; ids?: string[] }

    if (!lessonId || !Array.isArray(ids)) {
      return c.json({ error: 'lessonId, ids required' }, 400)
    }

    const lid = typeof lessonId === 'string' ? parseInt(lessonId, 10) : lessonId
    const lesson = await loadLessonForUser(lid, user.tenantId)
    if (!lesson) {
      return c.json({ error: 'Lesson not found or access denied' }, 404)
    }

    const meta = asMeta(lesson.videoMeta)
    const sources = getSources(meta)
    const byId = new Map(sources.map(s => [s.id, s]))
    const reordered: VideoSource[] = []
    for (const id of ids) {
      const s = byId.get(id)
      if (s) {
        reordered.push(s)
        byId.delete(id)
      }
    }
    for (const leftover of byId.values()) reordered.push(leftover)

    const nextMeta: VideoMeta = { ...meta, sources: reordered }

    await prisma.lesson.update({
      where: { id: lid },
      data: {
        videoUrl: reordered[0]?.url ?? null,
        videoMeta: nextMeta as any,
      },
    })

    return c.json({ sources: reordered })
  } catch (error) {
    console.error('[video/sources/order] Error:', error)
    return c.json({ error: 'Failed to reorder sources' }, 500)
  }
})

/**
 * DELETE /video/sources/:sourceId?lessonId=...
 * Remove a source. Deletes underlying Bunny video / S3 file.
 */
video.delete('/sources/:sourceId', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const sourceId = c.req.param('sourceId')
    const lessonIdRaw = c.req.query('lessonId')
    const lessonId = lessonIdRaw ? parseInt(lessonIdRaw, 10) : NaN

    if (!Number.isFinite(lessonId)) {
      return c.json({ error: 'lessonId required' }, 400)
    }

    const lesson = await loadLessonForUser(lessonId, user.tenantId)
    if (!lesson) {
      return c.json({ error: 'Lesson not found or access denied' }, 404)
    }

    const meta = asMeta(lesson.videoMeta)
    const sources = getSources(meta)
    const target = sources.find(s => s.id === sourceId)
    if (!target) {
      return c.json({ error: 'Source not found' }, 404)
    }

    if (target.kind === 'bunny' && target.bunnyVideoId) {
      const videoService = await getActiveVideoService(user.tenantId)
      await videoService.deleteVideo(target.bunnyVideoId).catch(err =>
        console.warn('[video/sources delete] Bunny delete failed:', err)
      )
    } else if (target.kind === 's3' && target.storageFileId) {
      const storage = await getActiveStorageService(user.tenantId)
      await storage.deleteFile(target.storageFileId).catch(err =>
        console.warn('[video/sources delete] S3 delete failed:', err)
      )
    }

    const remaining = sources.filter(s => s.id !== sourceId)

    if (remaining.length === 0) {
      await prisma.lesson.update({
        where: { id: lessonId },
        data: {
          videoUrl: null,
          videoMeta: Prisma.DbNull,
          durationSec: null,
          transcript: Prisma.DbNull,
        },
      })
    } else {
      const nextMeta: VideoMeta = {
        ...meta,
        sources: remaining,
        ...(target.kind === 'bunny'
          ? {
              bunnyVideoId: undefined,
              isHosted: remaining[0]!.kind === 'bunny',
              encodingStatus: undefined,
              encodingProgress: undefined,
              storageSize: undefined,
            }
          : {}),
      }
      await prisma.lesson.update({
        where: { id: lessonId },
        data: {
          videoUrl: remaining[0]!.url,
          videoMeta: nextMeta as any,
        },
      })
    }

    return c.json({ sources: remaining })
  } catch (error) {
    console.error('[video/sources/:sourceId] DELETE Error:', error)
    return c.json({ error: 'Failed to delete source' }, 500)
  }
})

export default video
