/**
 * Video Service
 *
 * Manages video hosting operations for both Community and Cloud editions.
 * Similar pattern to StorageService for consistency.
 */

import { prisma } from '../prisma'
import { parseTenantMetadata } from '../metadata'
import { decrypt } from '../encryption'
import { env } from '../../config/env'
import { BunnyStreamProvider } from './providers/bunny-provider'
import type { VideoProvider, VideoUploadResult, VideoStatus, VideoMeta, VideoSource } from './providers/types'

function randomId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

export class VideoService {
  protected provider: VideoProvider | null = null
  protected tenantId: string
  protected initialized = false

  constructor(tenantId: string) {
    this.tenantId = tenantId
  }

  /**
   * Initialize video provider
   * Cloud Edition: uses env vars
   * Community Edition: uses tenant metadata
   *
   * Can be overridden by subclasses (e.g., CloudVideoService)
   */
  protected async initProvider(): Promise<VideoProvider | null> {
    if (this.initialized) {
      return this.provider
    }

    this.initialized = true

    // Cloud Edition: use env vars (if Bunny is configured)
    if (env.CLOUD_EDITION && env.cloud?.BUNNY_LIBRARY_ID && env.cloud?.BUNNY_API_KEY) {
      this.provider = new BunnyStreamProvider({
        libraryId: env.cloud.BUNNY_LIBRARY_ID,
        apiKey: env.cloud.BUNNY_API_KEY,
        pullZone: env.cloud.BUNNY_PULL_ZONE || '',
      })
      return this.provider
    }

    // Community Edition: use tenant metadata
    const tenant = await prisma.tenant.findUnique({
      where: { id: this.tenantId },
      select: { metadata: true },
    })

    if (!tenant) {
      console.error('[VideoService] Tenant not found:', this.tenantId)
      return null
    }

    const metadata = parseTenantMetadata(tenant.metadata)

    if (metadata.bunny) {
      if (!env.ENCRYPTION_KEY) {
        console.error('[VideoService] ENCRYPTION_KEY not set, cannot decrypt Bunny credentials')
        return null
      }

      try {
        const decryptedApiKey = decrypt(metadata.bunny.apiKey, env.ENCRYPTION_KEY)

        this.provider = new BunnyStreamProvider({
          libraryId: metadata.bunny.libraryId,
          apiKey: decryptedApiKey,
          pullZone: metadata.bunny.pullZone,
        })

        return this.provider
      } catch (error) {
        console.error('[VideoService] Failed to initialize Bunny provider:', error)
        return null
      }
    }

    return null
  }

  /**
   * Check if video hosting is configured
   */
  async isConfigured(): Promise<boolean> {
    const provider = await this.initProvider()
    return provider !== null
  }

  /**
   * Get provider name (for API response)
   */
  async getProviderName(): Promise<string | null> {
    const provider = await this.initProvider()
    return provider?.name ?? null
  }

  /**
   * Create a new video upload
   * Returns video ID and TUS endpoint for client-side upload
   */
  async createVideoUpload(title: string): Promise<VideoUploadResult> {
    const provider = await this.initProvider()
    if (!provider) {
      return { success: false, error: 'Video hosting not configured' }
    }

    // For Community Edition with BunnyStreamProvider, use tenant collection
    if (provider instanceof BunnyStreamProvider) {
      const collectionName = `tenant-${this.tenantId}`
      const collectionId = await provider.getOrCreateCollection(collectionName)
      return provider.createVideo(title, collectionId || undefined)
    }

    return provider.createVideo(title)
  }

  /**
   * Get TUS upload headers for authentication
   * Client needs these headers to upload directly to Bunny
   */
  async getTusUploadHeaders(
    videoId: string,
    expirationTime?: number
  ): Promise<Record<string, string> | null> {
    const provider = await this.initProvider()
    if (!provider) {
      return null
    }

    if (provider instanceof BunnyStreamProvider) {
      // Default expiration: 1 hour from now
      const expTime = expirationTime || Math.floor(Date.now() / 1000) + 3600
      return provider.getTusHeaders(videoId, expTime)
    }

    return null
  }

  /**
   * Get video encoding/processing status
   */
  async getVideoStatus(videoId: string): Promise<VideoStatus | null> {
    const provider = await this.initProvider()
    if (!provider) {
      return null
    }

    return provider.getStatus(videoId)
  }

  /**
   * Delete a video
   */
  async deleteVideo(videoId: string): Promise<{ success: boolean; error?: string }> {
    const provider = await this.initProvider()
    if (!provider) {
      return { success: false, error: 'Video hosting not configured' }
    }

    return provider.deleteVideo(videoId)
  }

  /**
   * Get HLS playback URL for a video
   */
  async getPlaybackUrl(videoId: string): Promise<string | null> {
    const provider = await this.initProvider()
    if (!provider) {
      return null
    }

    return provider.getPlaybackUrl(videoId)
  }

  /**
   * Get thumbnail URL for a video
   */
  async getThumbnailUrl(videoId: string): Promise<string | null> {
    const provider = await this.initProvider()
    if (!provider) {
      return null
    }

    return provider.getThumbnailUrl(videoId)
  }

  /**
   * Download video as MP4 buffer (for transcription).
   * Uses lowest quality to minimize file size.
   */
  async downloadVideoMp4(videoId: string, quality = '360p'): Promise<Response | null> {
    const provider = await this.initProvider()
    if (!provider || !(provider instanceof BunnyStreamProvider)) return null
    return provider.downloadMp4(videoId, quality)
  }

  /**
   * Verify provider connection
   */
  async verify(): Promise<boolean> {
    const provider = await this.initProvider()
    if (!provider) {
      return false
    }

    return provider.verify()
  }

  /**
   * Update lesson with video info after encoding completes
   */
  async updateLessonVideo(
    lessonId: number,
    videoId: string,
    status: VideoStatus
  ): Promise<void> {
    if (status.status !== 'finished') {
      return
    }

    const provider = await this.initProvider()
    if (!provider) {
      return
    }

    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      select: { videoMeta: true },
    })
    const prevMeta = (lesson?.videoMeta as VideoMeta | null) ?? {}
    const prevSources = Array.isArray(prevMeta.sources) ? prevMeta.sources : []

    const playbackUrl = status.hlsUrl || provider.getPlaybackUrl(videoId)

    const bunnySource: VideoSource = {
      id: prevSources.find(s => s.bunnyVideoId === videoId)?.id ?? randomId(),
      kind: 'bunny',
      url: playbackUrl,
      bunnyVideoId: videoId,
      posterUrl: status.thumbnailUrl,
    }

    const others = prevSources.filter(s => s.bunnyVideoId !== videoId)
    const sources: VideoSource[] = prevSources.length === 0 ? [bunnySource] : [bunnySource, ...others]

    const videoMeta: VideoMeta = {
      ...prevMeta,
      bunnyVideoId: videoId,
      duration: status.duration,
      isHosted: true,
      encodingStatus: 'ready',
      storageSize: status.storageSize,
      poster: status.thumbnailUrl,
      sources,
    }

    await prisma.lesson.update({
      where: { id: lessonId },
      data: {
        videoUrl: sources[0]!.url,
        videoMeta: videoMeta as any,
        durationSec: status.duration,
      },
    })
  }
}

/**
 * Get VideoService instance for a tenant
 */
export function getVideoService(tenantId: string): VideoService {
  return new VideoService(tenantId)
}

/**
 * Get the active video service (Cloud or Community)
 * Similar pattern to getActiveStorageService in upload.ts
 */
export async function getActiveVideoService(tenantId: string): Promise<VideoService> {
  // Cloud Edition: try to use cloud video service with tracking
  if (env.CLOUD_EDITION) {
    try {
      const cloudVideoModulePath =
        process.env.CLOUD_VIDEO_MODULE_PATH || '../../../cloud/api/video/index'
      const { getCloudVideoService } = await import(cloudVideoModulePath)
      return getCloudVideoService(tenantId)
    } catch {
      // Fallback to community edition if cloud service not available
    }
  }

  // Community Edition: use standard video service
  return getVideoService(tenantId)
}
