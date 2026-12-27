/**
 * Video Provider Interface
 *
 * Abstract interface for video hosting providers (Bunny Stream, etc.)
 */

export interface VideoUploadResult {
  success: boolean
  videoId?: string
  tusEndpoint?: string // TUS upload URL for resumable uploads
  error?: string
}

export interface VideoStatus {
  videoId: string
  status: 'queued' | 'processing' | 'encoding' | 'finished' | 'failed'
  progress?: number // 0-100 encoding progress
  duration?: number // seconds
  thumbnailUrl?: string
  hlsUrl?: string
  storageSize?: number // bytes (for usage tracking)
  resolutions?: string[] // available qualities ['720p', '1080p', '4k']
}

export interface VideoProvider {
  name: string

  /**
   * Create a new video placeholder in the provider
   * Returns videoId and TUS endpoint for upload
   */
  createVideo(title: string, collectionId?: string): Promise<VideoUploadResult>

  /**
   * Get TUS upload endpoint for a video
   */
  getTusEndpoint(videoId: string): string

  /**
   * Get video encoding/processing status
   */
  getStatus(videoId: string): Promise<VideoStatus>

  /**
   * Delete a video from the provider
   */
  deleteVideo(videoId: string): Promise<{ success: boolean; error?: string }>

  /**
   * Get HLS playback URL for a video
   */
  getPlaybackUrl(videoId: string): string

  /**
   * Get thumbnail URL for a video
   */
  getThumbnailUrl(videoId: string): string

  /**
   * Verify provider connection/credentials
   */
  verify(): Promise<boolean>
}

export type VideoSourceKind = 'bunny' | 's3' | 'youtube' | 'vimeo' | 'external'

export interface VideoSource {
  id: string
  kind: VideoSourceKind
  url: string
  label?: string
  bunnyVideoId?: string
  storageFileId?: string
  posterUrl?: string
}

/**
 * VideoMeta stored in Lesson.videoMeta JSON field
 */
export interface VideoMeta {
  // Existing fields
  poster?: string
  subtitlesUrl?: string

  // Bunny-specific
  bunnyVideoId?: string
  duration?: number // seconds (from encoding)
  isHosted?: boolean // true = Bunny/provider, false = external URL
  encodingStatus?: 'pending' | 'processing' | 'ready' | 'failed'
  encodingProgress?: number // 0-100
  storageSize?: number // bytes

  // Multi-source playback (ordered by priority; first = default)
  sources?: VideoSource[]
}
