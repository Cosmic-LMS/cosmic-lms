/**
 * Video API Client
 *
 * Client-side API functions for video hosting (Bunny Stream).
 */

import { authFetch } from '@/lib/auth-fetch'
import { planLimitErrorFrom } from '@/app/lib/plan-limit-error';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

// ============ TYPES ============

export interface VideoStatus {
  videoId: string;
  status: 'queued' | 'processing' | 'encoding' | 'finished' | 'failed';
  progress?: number;
  duration?: number;
  thumbnailUrl?: string;
  hlsUrl?: string;
  storageSize?: number;
  resolutions?: string[];
}

export interface VideoHostingStatus {
  configured: boolean;
  provider?: string;
  maxFileSize?: number;
}

export interface CreateVideoResponse {
  videoId: string;
  tusEndpoint: string;
  tusHeaders: Record<string, string>;
  lessonId?: number;
}

export type VideoSourceKind = 'bunny' | 's3' | 'youtube' | 'vimeo' | 'external';

export interface VideoSource {
  id: string;
  kind: VideoSourceKind;
  url: string;
  label?: string;
  bunnyVideoId?: string;
  storageFileId?: string;
  posterUrl?: string;
}

export interface VideoMeta {
  poster?: string;
  subtitlesUrl?: string;
  bunnyVideoId?: string;
  duration?: number;
  isHosted?: boolean;
  encodingStatus?: 'pending' | 'processing' | 'ready' | 'failed';
  encodingProgress?: number;
  storageSize?: number;
  sources?: VideoSource[];
}

// ============ API FUNCTIONS ============

/**
 * Check if video hosting is configured for the tenant
 */
export async function getVideoHostingStatus(): Promise<VideoHostingStatus> {
  const response = await authFetch(`${API_URL}/video/status`);

  if (!response.ok) {
    throw new Error('Failed to fetch video hosting status');
  }

  return response.json();
}

/**
 * Create a video placeholder and get TUS upload endpoint
 */
export async function createVideoUpload(
  title: string,
  lessonId?: number
): Promise<CreateVideoResponse> {
  const response = await authFetch(`${API_URL}/video/create`, {
    method: 'POST',
    body: JSON.stringify({ title, lessonId }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw planLimitErrorFrom(error) ?? new Error(error.error || 'Failed to create video');
  }

  return response.json();
}

/**
 * Get video encoding/processing status
 */
export async function getVideoStatus(videoId: string): Promise<VideoStatus> {
  const response = await authFetch(`${API_URL}/video/${videoId}/status`);

  if (!response.ok) {
    throw new Error('Failed to fetch video status');
  }

  const data = await response.json();
  return data.status;
}

/**
 * Delete a video
 */
export async function deleteVideo(
  videoId: string,
  lessonId?: number
): Promise<void> {
  const response = await authFetch(`${API_URL}/video/${videoId}`, {
    method: 'DELETE',
    body: JSON.stringify({ lessonId }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || 'Failed to delete video');
  }
}

/**
 * Complete video upload and link to lesson
 */
export async function completeVideoUpload(
  videoId: string,
  lessonId: number
): Promise<{
  status: string;
  hlsUrl: string;
  thumbnailUrl: string;
}> {
  const response = await authFetch(`${API_URL}/video/${videoId}/complete`, {
    method: 'POST',
    body: JSON.stringify({ lessonId }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || 'Failed to complete video upload');
  }

  return response.json();
}

/**
 * Append an S3-hosted mp4 source to a lesson.
 */
export async function addS3VideoSource(params: {
  lessonId: number;
  url: string;
  storageFileId: string;
  label?: string;
  posterUrl?: string;
}): Promise<{ source: VideoSource; sources: VideoSource[] }> {
  const response = await authFetch(`${API_URL}/video/sources/s3`, {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || 'Failed to add S3 source');
  }
  return response.json();
}

/**
 * Append an external URL source (YouTube/Vimeo/direct).
 */
export async function addExternalVideoSource(params: {
  lessonId: number;
  url: string;
  label?: string;
  kind?: VideoSourceKind;
}): Promise<{ source: VideoSource; sources: VideoSource[] }> {
  const response = await authFetch(`${API_URL}/video/sources/external`, {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || 'Failed to add external source');
  }
  return response.json();
}

/**
 * Reorder sources in a lesson.
 */
export async function reorderVideoSources(
  lessonId: number,
  ids: string[]
): Promise<{ sources: VideoSource[] }> {
  const response = await authFetch(`${API_URL}/video/sources/order`, {
    method: 'PATCH',
    body: JSON.stringify({ lessonId, ids }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || 'Failed to reorder sources');
  }
  return response.json();
}

/**
 * Remove a source by id. Deletes underlying Bunny video / S3 file too.
 */
export async function removeVideoSource(
  lessonId: number,
  sourceId: string
): Promise<{ sources: VideoSource[] }> {
  const response = await authFetch(
    `${API_URL}/video/sources/${sourceId}?lessonId=${lessonId}`,
    { method: 'DELETE' }
  );
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || 'Failed to remove source');
  }
  return response.json();
}

/**
 * Poll video status until encoding is complete
 */
export async function pollVideoStatus(
  videoId: string,
  onProgress?: (status: VideoStatus) => void,
  interval = 3000,
  timeout = 600000 // 10 minutes
): Promise<VideoStatus> {
  const startTime = Date.now();

  return new Promise((resolve, reject) => {
    const poll = async () => {
      try {
        const status = await getVideoStatus(videoId);
        onProgress?.(status);

        if (status.status === 'finished') {
          resolve(status);
          return;
        }

        if (status.status === 'failed') {
          reject(new Error('Video encoding failed'));
          return;
        }

        if (Date.now() - startTime > timeout) {
          reject(new Error('Video encoding timeout'));
          return;
        }

        setTimeout(poll, interval);
      } catch (error) {
        reject(error);
      }
    };

    poll();
  });
}
