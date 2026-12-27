/**
 * Bunny Stream Video Provider
 *
 * Integration with Bunny Stream API for video hosting.
 * https://docs.bunny.net/reference/video
 */

import crypto from 'crypto'
import type { VideoProvider, VideoUploadResult, VideoStatus } from './types'

export interface BunnyProviderConfig {
  libraryId: string
  apiKey: string
  pullZone: string // e.g., 'vz-abc123-456'
}

// Bunny API response types
interface BunnyVideoResponse {
  guid: string
  libraryId: number
  title: string
  dateUploaded: string
  status: number // 0=created, 1=uploaded, 2=processing, 3=transcoding, 4=finished, 5=error
  length: number // duration in seconds
  storageSize: number // bytes
  encodeProgress: number // 0-100
  availableResolutions: string | null // comma-separated: "720p,1080p"
  thumbnailFileName: string | null
}

// Bunny video status codes
const BUNNY_STATUS = {
  CREATED: 0,
  UPLOADED: 1,
  PROCESSING: 2,
  TRANSCODING: 3,
  FINISHED: 4,
  ERROR: 5,
} as const

export class BunnyStreamProvider implements VideoProvider {
  name = 'bunny-stream'
  private config: BunnyProviderConfig
  private baseUrl = 'https://video.bunnycdn.com/library'

  constructor(config: BunnyProviderConfig) {
    this.config = config
  }

  /**
   * Create a new video in Bunny Stream
   */
  async createVideo(title: string, collectionId?: string): Promise<VideoUploadResult> {
    try {
      const response = await fetch(`${this.baseUrl}/${this.config.libraryId}/videos`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          AccessKey: this.config.apiKey,
        },
        body: JSON.stringify({
          title,
          collectionId: collectionId || undefined,
        }),
      })

      if (!response.ok) {
        const error = await response.text()
        console.error('[BunnyStreamProvider] createVideo failed:', error)
        return { success: false, error: `Failed to create video: ${response.status}` }
      }

      const data = (await response.json()) as BunnyVideoResponse

      return {
        success: true,
        videoId: data.guid,
        tusEndpoint: this.getTusEndpoint(data.guid),
      }
    } catch (error) {
      console.error('[BunnyStreamProvider] createVideo error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }

  /**
   * Create a collection in Bunny Stream
   */
  async createCollection(name: string): Promise<{ success: boolean; collectionId?: string; error?: string }> {
    try {
      const response = await fetch(`${this.baseUrl}/${this.config.libraryId}/collections`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          AccessKey: this.config.apiKey,
        },
        body: JSON.stringify({ name }),
      })

      if (!response.ok) {
        const error = await response.text()
        console.error('[BunnyStreamProvider] createCollection failed:', error)
        return { success: false, error: `Failed to create collection: ${response.status}` }
      }

      const data = await response.json()
      return { success: true, collectionId: data.guid }
    } catch (error) {
      console.error('[BunnyStreamProvider] createCollection error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }

  /**
   * Get collection by name (returns first match)
   */
  async getCollectionByName(name: string): Promise<string | null> {
    try {
      const response = await fetch(
        `${this.baseUrl}/${this.config.libraryId}/collections?search=${encodeURIComponent(name)}`,
        {
          headers: {
            Accept: 'application/json',
            AccessKey: this.config.apiKey,
          },
        }
      )

      if (!response.ok) {
        return null
      }

      const data = await response.json()
      // Find exact match
      const collection = data.items?.find((c: any) => c.name === name)
      return collection?.guid || null
    } catch (error) {
      console.error('[BunnyStreamProvider] getCollectionByName error:', error)
      return null
    }
  }

  /**
   * Get or create collection by name
   */
  async getOrCreateCollection(name: string): Promise<string | null> {
    // First try to find existing collection
    let collectionId = await this.getCollectionByName(name)

    if (!collectionId) {
      // Create new collection
      const result = await this.createCollection(name)
      if (result.success && result.collectionId) {
        collectionId = result.collectionId
      }
    }

    return collectionId
  }

  /**
   * Get TUS upload endpoint for resumable uploads
   */
  getTusEndpoint(videoId: string): string {
    // TUS endpoint format for Bunny Stream
    // Client should set headers: AuthorizationSignature, AuthorizationExpire, VideoId, LibraryId
    return `https://video.bunnycdn.com/tusupload`
  }

  /**
   * Get TUS upload headers for authentication
   */
  getTusHeaders(videoId: string, expirationTime: number): Record<string, string> {
    // Generate SHA256 signature: libraryId + apiKey + expirationTime + videoId
    // This needs to be done server-side and passed to client
    return {
      AuthorizationSignature: this.generateSignature(videoId, expirationTime),
      AuthorizationExpire: expirationTime.toString(),
      VideoId: videoId,
      LibraryId: this.config.libraryId,
    }
  }

  /**
   * Generate TUS authentication signature
   */
  private generateSignature(videoId: string, expirationTime: number): string {
    // SHA256(library_id + api_key + expiration_time + video_id)
    const data = `${this.config.libraryId}${this.config.apiKey}${expirationTime}${videoId}`
    return crypto.createHash('sha256').update(data).digest('hex')
  }

  /**
   * Get video status from Bunny
   */
  async getStatus(videoId: string): Promise<VideoStatus> {
    try {
      const response = await fetch(
        `${this.baseUrl}/${this.config.libraryId}/videos/${videoId}`,
        {
          headers: {
            Accept: 'application/json',
            AccessKey: this.config.apiKey,
          },
        }
      )

      if (!response.ok) {
        return {
          videoId,
          status: 'failed',
        }
      }

      const data = (await response.json()) as BunnyVideoResponse

      return {
        videoId: data.guid,
        status: this.mapBunnyStatus(data.status),
        progress: data.encodeProgress,
        duration: data.length,
        storageSize: data.storageSize,
        thumbnailUrl:
          data.thumbnailFileName && data.status === BUNNY_STATUS.FINISHED
            ? this.getThumbnailUrl(data.guid)
            : undefined,
        hlsUrl:
          data.status === BUNNY_STATUS.FINISHED ? this.getPlaybackUrl(data.guid) : undefined,
        resolutions: data.availableResolutions?.split(',').filter(Boolean) || [],
      }
    } catch (error) {
      console.error('[BunnyStreamProvider] getStatus error:', error)
      return {
        videoId,
        status: 'failed',
      }
    }
  }

  /**
   * Map Bunny status code to our status enum
   */
  private mapBunnyStatus(
    bunnyStatus: number
  ): 'queued' | 'processing' | 'encoding' | 'finished' | 'failed' {
    switch (bunnyStatus) {
      case BUNNY_STATUS.CREATED:
      case BUNNY_STATUS.UPLOADED:
        return 'queued'
      case BUNNY_STATUS.PROCESSING:
        return 'processing'
      case BUNNY_STATUS.TRANSCODING:
        return 'encoding'
      case BUNNY_STATUS.FINISHED:
        return 'finished'
      case BUNNY_STATUS.ERROR:
      default:
        return 'failed'
    }
  }

  /**
   * Delete video from Bunny
   */
  async deleteVideo(videoId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await fetch(
        `${this.baseUrl}/${this.config.libraryId}/videos/${videoId}`,
        {
          method: 'DELETE',
          headers: {
            AccessKey: this.config.apiKey,
          },
        }
      )

      if (!response.ok) {
        const error = await response.text()
        return { success: false, error: `Failed to delete video: ${error}` }
      }

      return { success: true }
    } catch (error) {
      console.error('[BunnyStreamProvider] deleteVideo error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }

  /**
   * Get the CDN hostname from pullZone config
   * Handles both formats: "vz-xxx-123" or "vz-xxx-123.b-cdn.net"
   */
  private getCdnHost(): string {
    const pullZone = this.config.pullZone
    // If already contains .b-cdn.net, use as-is (but clean up duplicates)
    if (pullZone.includes('.b-cdn.net')) {
      // Remove any duplicate .b-cdn.net and ensure single occurrence
      return pullZone.replace(/\.b-cdn\.net.*/g, '') + '.b-cdn.net'
    }
    return `${pullZone}.b-cdn.net`
  }

  /**
   * Get HLS playback URL
   */
  getPlaybackUrl(videoId: string): string {
    return `https://${this.getCdnHost()}/${videoId}/playlist.m3u8`
  }

  /**
   * Get thumbnail URL
   */
  getThumbnailUrl(videoId: string): string {
    return `https://${this.getCdnHost()}/${videoId}/thumbnail.jpg`
  }

  /**
   * Download video as MP4 from Bunny CDN (lowest available quality for transcription).
   * Returns the raw Response for streaming/buffering.
   */
  async downloadMp4(videoId: string, quality = '360p'): Promise<Response> {
    const url = `https://${this.getCdnHost()}/${videoId}/play_${quality}.mp4`
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`Failed to download video ${videoId}: ${response.status}`)
    }
    return response
  }

  /**
   * Verify connection to Bunny API
   */
  async verify(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/${this.config.libraryId}`, {
        headers: {
          Accept: 'application/json',
          AccessKey: this.config.apiKey,
        },
      })

      return response.ok
    } catch (error) {
      console.error('[BunnyStreamProvider] verify error:', error)
      return false
    }
  }

  /**
   * Get library statistics (for usage tracking)
   * Note: This uses the video API statistics endpoint
   */
  async getStatistics(): Promise<{
    storageUsed: number
    bandwidthUsed: number
    videoCount: number
  } | null> {
    try {
      const response = await fetch(
        `${this.baseUrl}/${this.config.libraryId}/statistics`,
        {
          headers: {
            Accept: 'application/json',
            AccessKey: this.config.apiKey,
          },
        }
      )

      if (!response.ok) {
        return null
      }

      const data = await response.json()
      return {
        storageUsed: data.storageUsed || 0,
        bandwidthUsed: data.bandwidthUsed || 0,
        videoCount: data.videoCount || 0,
      }
    } catch (error) {
      console.error('[BunnyStreamProvider] getStatistics error:', error)
      return null
    }
  }

  /**
   * Get library info from Bunny main API (includes StorageUsage and TrafficUsage)
   * This provides accurate usage data for billing
   *
   * @param accountApiKey - Bunny Account API Key (NOT the Stream Library API Key)
   *                        The main API requires account-level authentication
   */
  async getLibraryInfo(accountApiKey: string): Promise<{
    id: number
    name: string
    videoCount: number
    storageUsage: number // bytes
    trafficUsage: number // bytes (current month)
    pullZoneId: number
    apiKey: string
  } | null> {
    try {
      const response = await fetch(
        `https://api.bunny.net/videolibrary/${this.config.libraryId}`,
        {
          headers: {
            Accept: 'application/json',
            AccessKey: accountApiKey,
          },
        }
      )

      if (!response.ok) {
        console.error('[BunnyStreamProvider] getLibraryInfo failed:', response.status)
        return null
      }

      const data = await response.json()
      return {
        id: data.Id,
        name: data.Name,
        videoCount: data.VideoCount,
        storageUsage: data.StorageUsage,
        trafficUsage: data.TrafficUsage,
        pullZoneId: data.PullZoneId,
        apiKey: data.ApiKey,
      }
    } catch (error) {
      console.error('[BunnyStreamProvider] getLibraryInfo error:', error)
      return null
    }
  }

  /**
   * Point a library's encoding notifications at our webhook endpoint.
   *
   * Bunny has no account-wide webhook setting — it is configured per library,
   * which means every provisioned library needs this call or its videos never
   * report that they finished encoding.
   */
  static async setWebhookUrl(
    accountApiKey: string,
    libraryId: string | number,
    webhookUrl: string
  ): Promise<boolean> {
    try {
      const response = await fetch(`https://api.bunny.net/videolibrary/${libraryId}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          AccessKey: accountApiKey,
        },
        body: JSON.stringify({ WebhookUrl: webhookUrl }),
      })

      if (!response.ok) {
        console.error(
          '[BunnyStreamProvider] setWebhookUrl failed:',
          response.status,
          await response.text()
        )
        return false
      }

      return true
    } catch (error) {
      console.error('[BunnyStreamProvider] setWebhookUrl error:', error)
      return false
    }
  }

  /**
   * Read a library's keys from the account API.
   *
   * Used to backfill the read-only key for libraries that were provisioned
   * before webhook signature verification existed.
   */
  static async getLibraryKeys(
    accountApiKey: string,
    libraryId: string | number
  ): Promise<{ apiKey?: string; readOnlyApiKey?: string } | null> {
    try {
      const response = await fetch(`https://api.bunny.net/videolibrary/${libraryId}`, {
        headers: { Accept: 'application/json', AccessKey: accountApiKey },
      })

      if (!response.ok) {
        console.error('[BunnyStreamProvider] getLibraryKeys failed:', response.status)
        return null
      }

      const data = await response.json()
      return { apiKey: data.ApiKey, readOnlyApiKey: data.ReadOnlyApiKey }
    } catch (error) {
      console.error('[BunnyStreamProvider] getLibraryKeys error:', error)
      return null
    }
  }

  /**
   * Create a new video library using Account API Key
   * @param accountApiKey - Bunny.net Account API Key (not Stream API Key)
   * @param name - Name for the new library
   * @param webhookUrl - Where Bunny should report encoding progress. Skipped when absent.
   * @returns Library details including ID, API keys, and pull zone
   */
  static async createLibrary(
    accountApiKey: string,
    name: string,
    webhookUrl?: string
  ): Promise<{
    success: boolean
    libraryId?: string
    apiKey?: string
    readOnlyApiKey?: string
    pullZoneId?: number
    pullZone?: string
    error?: string
  }> {
    try {
      const response = await fetch('https://api.bunny.net/videolibrary', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          AccessKey: accountApiKey,
        },
        body: JSON.stringify({ Name: name }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        console.error('[BunnyStreamProvider] createLibrary failed:', errorText)
        return { success: false, error: `Failed to create library: ${response.status}` }
      }

      const data = await response.json()

      // Get the actual Pull Zone hostname from the API and configure access settings
      let pullZone: string | undefined
      if (data.PullZoneId) {
        try {
          // First, get Pull Zone details
          const pzResponse = await fetch(`https://api.bunny.net/pullzone/${data.PullZoneId}`, {
            headers: {
              Accept: 'application/json',
              AccessKey: accountApiKey,
            },
          })

          if (pzResponse.ok) {
            const pzData = await pzResponse.json()
            pullZone = `${pzData.Name}.b-cdn.net`

            // Configure Pull Zone for proper access (CORS, no referrer blocking)
            await BunnyStreamProvider.configurePullZone(accountApiKey, data.PullZoneId)
          }
        } catch (e) {
          console.warn('[BunnyStreamProvider] Failed to fetch/configure Pull Zone:', e)
        }
      }

      // Best-effort: a library without a webhook still works, videos just stop
      // reporting when they finish encoding. Not worth failing provisioning over.
      if (webhookUrl) {
        const ok = await BunnyStreamProvider.setWebhookUrl(accountApiKey, data.Id, webhookUrl)
        if (!ok) {
          console.warn(
            `[BunnyStreamProvider] Library ${data.Id} created without a webhook — encoding callbacks will not arrive until it is set`
          )
        }
      }

      return {
        success: true,
        libraryId: String(data.Id),
        apiKey: data.ApiKey,
        readOnlyApiKey: data.ReadOnlyApiKey,
        pullZoneId: data.PullZoneId,
        pullZone,
      }
    } catch (error) {
      console.error('[BunnyStreamProvider] createLibrary error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }

  /**
   * Configure Pull Zone with proper access settings
   * - Enable CORS headers for video streaming
   * - Disable BlockNoneReferrer to allow direct access
   */
  static async configurePullZone(
    accountApiKey: string,
    pullZoneId: number
  ): Promise<boolean> {
    try {
      const response = await fetch(`https://api.bunny.net/pullzone/${pullZoneId}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          AccessKey: accountApiKey,
        },
        body: JSON.stringify({
          // Enable CORS headers
          EnableAccessControlOriginHeader: true,
          // Allow CORS for video streaming file types
          AccessControlOriginHeaderExtensions: [
            'm3u8',
            'ts',
            'mp4',
            'webm',
            'jpg',
            'jpeg',
            'png',
            'webp',
            'vtt',
            'srt',
          ],
          // Don't block requests without Referer header
          BlockNoneReferrer: false,
          // Enable EU GeoZone by default (can be expanded later)
          EnableGeoZoneEU: true,
        }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        console.error('[BunnyStreamProvider] configurePullZone failed:', errorText)
        return false
      }

      console.log('[BunnyStreamProvider] Pull Zone configured successfully:', pullZoneId)
      return true
    } catch (error) {
      console.error('[BunnyStreamProvider] configurePullZone error:', error)
      return false
    }
  }
}
