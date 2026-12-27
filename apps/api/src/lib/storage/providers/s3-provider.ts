import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import type {
  StorageProvider,
  UploadOptions,
  UploadResult,
  DeleteResult,
  GetSignedUrlOptions,
} from './types'
import {
  type MultipartCapableProvider,
  type MultipartPart,
  type MultipartPartUrl,
  s3AbortMultipartUpload,
  s3CompleteMultipartUpload,
  s3CreateMultipartUpload,
  s3PresignParts,
} from './s3-multipart'

export interface S3ProviderConfig {
  endpoint: string
  region?: string
  bucket: string
  accessKeyId: string
  secretAccessKey: string
  publicUrl?: string
}

export class S3Provider implements StorageProvider, MultipartCapableProvider {
  name = 's3'
  private client: S3Client
  private config: S3ProviderConfig
  private presignClient?: S3Client
  private bucket: string
  private endpoint: string
  private publicUrl?: string

  constructor(config: S3ProviderConfig) {
    this.bucket = config.bucket
    this.endpoint = config.endpoint
    this.publicUrl = config.publicUrl
    this.config = config

    this.client = new S3Client({
      endpoint: config.endpoint,
      region: config.region || 'us-east-1',
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: true, // Required for MinIO and other S3-compatible services
    })
  }

  /**
   * Every S3 call gets a deadline. Without one a dead endpoint hangs the caller
   * for minutes (Beget, 03.11.2026: ~400s per upload), and whatever awaits it —
   * a request, a webhook — times out upstream instead of failing fast.
   */
  private deadline(timeoutMs = 15_000) {
    return { abortSignal: AbortSignal.timeout(timeoutMs) }
  }

  async upload(options: UploadOptions): Promise<UploadResult> {
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: options.key,
          Body: options.body,
          ContentType: options.contentType,
          ContentLength: options.contentLength,
          Metadata: options.metadata,
        }),
        // 20s base plus room for a slow 256 KB/s link, so big files still fit
        this.deadline(20_000 + Math.ceil((options.contentLength ?? 0) / 256))
      )

      return {
        success: true,
        key: options.key,
        url: this.getPublicUrl(options.key),
        size: options.contentLength,
      }
    } catch (error: any) {
      const details = {
        name: error?.name,
        message: error?.message,
        code: error?.Code || error?.$metadata?.httpStatusCode,
        requestId: error?.$metadata?.requestId,
        bucket: this.bucket,
        key: options.key,
        contentType: options.contentType,
        contentLength: options.contentLength,
      }
      console.error('[S3Provider] Upload failed:', JSON.stringify(details, null, 2))
      const errorMessage = error?.message || error?.name || 'Upload failed'
      return {
        success: false,
        error: errorMessage === 'UnknownError'
          ? `S3 upload failed (${error?.name || 'unknown'}, status: ${error?.$metadata?.httpStatusCode || '?'})`
          : errorMessage,
      }
    }
  }

  async delete(key: string): Promise<DeleteResult> {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
        this.deadline()
      )
      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Delete failed',
      }
    }
  }

  async deleteMany(keys: string[]): Promise<DeleteResult> {
    if (keys.length === 0) {
      return { success: true }
    }

    try {
      await this.client.send(
        new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: {
            Objects: keys.map((key) => ({ Key: key })),
          },
        }),
        this.deadline()
      )
      return { success: true }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Batch delete failed',
      }
    }
  }

  async getSignedUrl(options: GetSignedUrlOptions): Promise<string> {
    const command =
      options.operation === 'getObject'
        ? new GetObjectCommand({ Bucket: this.bucket, Key: options.key })
        : new PutObjectCommand({ Bucket: this.bucket, Key: options.key })

    return getSignedUrl(this.client, command, {
      expiresIn: options.expiresIn || 3600,
    })
  }

  /**
   * Client for URLs the browser uses directly. SDK >= 3.729 adds CRC32 checksum
   * headers by default; a presigned UploadPart would then carry the checksum of
   * an empty body and the store rejects the real part. WHEN_REQUIRED keeps
   * presigned URLs plain on every S3-compatible store.
   */
  private getPresignClient(): S3Client {
    if (!this.presignClient) {
      this.presignClient = new S3Client({
        endpoint: this.config.endpoint,
        region: this.config.region || 'us-east-1',
        credentials: {
          accessKeyId: this.config.accessKeyId,
          secretAccessKey: this.config.secretAccessKey,
        },
        forcePathStyle: true,
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      })
    }
    return this.presignClient
  }

  createMultipartUpload(options: {
    key: string
    contentType: string
    metadata?: Record<string, string>
  }): Promise<{ key: string; uploadId: string }> {
    return s3CreateMultipartUpload(this.getPresignClient(), this.bucket, options)
  }

  getMultipartPartUrls(options: {
    key: string
    uploadId: string
    partNumbers: number[]
    expiresIn?: number
    contentLengths?: Record<number, number>
  }): Promise<MultipartPartUrl[]> {
    return s3PresignParts(this.getPresignClient(), this.bucket, options)
  }

  async completeMultipartUpload(options: {
    key: string
    uploadId: string
    parts: MultipartPart[]
  }): Promise<{ key: string; url: string; size: number }> {
    const { key, size } = await s3CompleteMultipartUpload(
      this.getPresignClient(),
      this.bucket,
      options
    )
    return { key, url: this.getPublicUrl(key), size }
  }

  abortMultipartUpload(options: { key: string; uploadId: string }): Promise<void> {
    return s3AbortMultipartUpload(this.getPresignClient(), this.bucket, options)
  }

  getPublicUrl(key: string): string {
    if (this.publicUrl) {
      return `${this.publicUrl}/${key}`
    }
    // Use endpoint + bucket (path-style) for S3-compatible providers
    const base = this.endpoint.replace(/\/$/, '')
    return `${base}/${this.bucket}/${key}`
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
        this.deadline()
      )
      return true
    } catch {
      return false
    }
  }

  async getObjectSize(key: string): Promise<number> {
    try {
      const result = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
        this.deadline()
      )
      return result.ContentLength || 0
    } catch {
      return 0
    }
  }

  async listObjects(prefix: string): Promise<{ key: string; size: number }[]> {
    try {
      const result = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
        }),
        this.deadline()
      )

      return (result.Contents || []).map((obj) => ({
        key: obj.Key || '',
        size: obj.Size || 0,
      }))
    } catch {
      return []
    }
  }

  async verify(): Promise<{ success: boolean; error?: string }> {
    try {
      // ListObjectsV2 with MaxKeys=1 is the most compatible way to verify bucket access
      await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          MaxKeys: 1,
        }),
        this.deadline()
      )
      return { success: true }
    } catch (error: any) {
      const message = error.message || error.Code || error.name || 'Unknown error'
      return { success: false, error: message }
    }
  }
}
