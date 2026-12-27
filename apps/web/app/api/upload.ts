import { planLimitErrorFrom } from '@/app/lib/plan-limit-error';

export interface UploadStatus {
  configured: boolean;
  maxFileSizes?: {
    image: number;
    video: number;
    document: number;
  };
  allowedTypes?: {
    image: string[];
    video: string[];
    document: string[];
  };
  diagnostics?: {
    isCloudEdition: boolean;
    cloudModuleLoaded: boolean;
    storageProviderInitialized: boolean;
    issues: string[];
  };
}

export interface UploadedFile {
  id: string;
  key: string;
  url: string;
  fileName: string;
  mimeType: string;
  size: number;
}

export interface UploadResult {
  message: string;
  file: UploadedFile;
}

/**
 * Check if file storage is configured
 */
export async function getUploadStatus(): Promise<UploadStatus> {
  try {
    // Use Next.js API route which has access to httpOnly cookies
    const response = await fetch('/api/upload/status', {
      credentials: 'include',
    });

    if (!response.ok) {
      if (process.env.NODE_ENV === 'development') {
        const errorText = await response.text();
        console.error('[API] Upload status failed:', response.status, errorText);
      }
      return {
        configured: false,
        diagnostics: {
          isCloudEdition: false,
          cloudModuleLoaded: false,
          storageProviderInitialized: false,
          issues: ['Failed to check storage status']
        }
      };
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('[API] Upload status error:', error);
    return {
      configured: false,
      diagnostics: {
        isCloudEdition: false,
        cloudModuleLoaded: false,
        storageProviderInitialized: false,
        issues: ['Network error - cannot reach server']
      }
    };
  }
}

/**
 * Upload a file to S3
 */
export async function uploadFile(
  file: File,
  entityType: string,
  entityId: string,
  field: string,
  onProgress?: (progress: number) => void
): Promise<UploadResult> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('entityType', entityType);
  formData.append('entityId', entityId);
  formData.append('field', field);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && onProgress) {
        const progress = Math.round((event.loaded / event.total) * 100);
        onProgress(progress);
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const result = JSON.parse(xhr.responseText);
          resolve(result);
        } catch {
          reject(new Error('Invalid response'));
        }
      } else {
        try {
          const error = JSON.parse(xhr.responseText);
          reject(planLimitErrorFrom(error) ?? new Error(error.error || 'Upload failed'));
        } catch {
          reject(new Error('Upload failed'));
        }
      }
    });

    xhr.addEventListener('error', () => {
      reject(new Error('Network error'));
    });

    xhr.addEventListener('abort', () => {
      reject(new Error('Upload cancelled'));
    });

    // Use Next.js API route which has access to httpOnly cookies
    xhr.open('POST', '/api/upload');
    xhr.withCredentials = true;
    xhr.send(formData);
  });
}

/**
 * Delete a file from S3
 */
export async function deleteFile(fileId: string): Promise<void> {
  // Use Next.js API route which has access to httpOnly cookies
  const response = await fetch(`/api/upload/${fileId}`, {
    method: 'DELETE',
    credentials: 'include',
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Delete failed' }));
    throw new Error(error.error || 'Delete failed');
  }
}
