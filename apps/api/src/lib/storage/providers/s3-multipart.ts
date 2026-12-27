/**
 * Direct-to-bucket multipart uploads (browser -> S3 via presigned UploadPart URLs).
 *
 * Large lesson videos must not pass through the API: Bun caps request bodies
 * at 128 MB by default, the API buffers multipart form data in memory, and a
 * long S3 PUT after the body arrived trips the 10 s idle timeout. Instead the
 * API only signs: the browser PUTs each part straight to the bucket, then the
 * API completes the upload and records the file.
 *
 * Shared by the community S3Provider and the cloud CloudStorageProvider, so
 * both editions (and every S3-compatible store: Timeweb, Beget, MinIO, AWS)
 * behave the same.
 *
 * Bucket requirement: CORS must allow PUT from the web origin and expose the
 * `ETag` header, or the browser cannot read part ETags to complete the upload.
 */

import {
  type S3Client,
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  HeadObjectCommand,
  UploadPartCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

export interface MultipartPart {
  partNumber: number
  etag: string
}

export interface MultipartPartUrl {
  partNumber: number
  url: string
}

export interface MultipartCapableProvider {
  /** `key` is provider-relative; the returned key is the real object key. */
  createMultipartUpload(options: {
    key: string
    contentType: string
    metadata?: Record<string, string>
  }): Promise<{ key: string; uploadId: string }>
  getMultipartPartUrls(options: {
    key: string
    uploadId: string
    partNumbers: number[]
    expiresIn?: number
    /** Exact byte size per part; signed into the URL so the browser cannot send more. */
    contentLengths?: Record<number, number>
  }): Promise<MultipartPartUrl[]>
  /** Returns the public URL and the stored size (from HEAD, not from the client). */
  completeMultipartUpload(options: {
    key: string
    uploadId: string
    parts: MultipartPart[]
  }): Promise<{ key: string; url: string; size: number }>
  abortMultipartUpload(options: { key: string; uploadId: string }): Promise<void>
}

export function supportsMultipart<T extends object>(
  provider: T | null | undefined
): provider is T & MultipartCapableProvider {
  return (
    !!provider &&
    typeof (provider as any).createMultipartUpload === 'function' &&
    typeof (provider as any).getMultipartPartUrls === 'function' &&
    typeof (provider as any).completeMultipartUpload === 'function' &&
    typeof (provider as any).abortMultipartUpload === 'function'
  )
}

/** S3 limits: parts 5 MiB..5 GiB (last part may be smaller), at most 10 000 parts. */
export const S3_MIN_PART_SIZE = 5 * 1024 * 1024
export const S3_MAX_PARTS = 10_000
/** Default part size: big enough for few requests, small enough to retry cheaply. */
export const DEFAULT_PART_SIZE = 16 * 1024 * 1024

/** Byte size of part `partNumber` (1-based) for a file of `size` bytes. */
export function partLength(size: number, partSize: number, partNumber: number): number {
  return Math.max(0, Math.min(partSize, size - (partNumber - 1) * partSize))
}

export function planParts(
  size: number,
  preferredPartSize = DEFAULT_PART_SIZE
): { partSize: number; partCount: number } {
  if (!Number.isFinite(size) || size <= 0) {
    throw new Error('File size must be a positive number')
  }
  let partSize = Math.max(preferredPartSize, S3_MIN_PART_SIZE)
  if (Math.ceil(size / partSize) > S3_MAX_PARTS) {
    // Round up to a whole MiB so every part but the last has the same size.
    partSize = Math.ceil(size / S3_MAX_PARTS / (1024 * 1024)) * 1024 * 1024
  }
  return { partSize, partCount: Math.max(1, Math.ceil(size / partSize)) }
}

/** Strip quotes some stores add and normalise for CompleteMultipartUpload. */
function normaliseEtag(etag: string): string {
  const bare = etag.trim().replace(/^W\//, '').replace(/^"+|"+$/g, '')
  return `"${bare}"`
}

export async function s3CreateMultipartUpload(
  client: S3Client,
  bucket: string,
  options: { key: string; contentType: string; metadata?: Record<string, string> }
): Promise<{ key: string; uploadId: string }> {
  const result = await client.send(
    new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: options.key,
      // Stored on the object, so GET serves video/mp4 and browsers play it
      // inline (with Range support) instead of downloading it.
      ContentType: options.contentType,
      Metadata: options.metadata,
    })
  )
  if (!result.UploadId) throw new Error('Storage did not return an UploadId')
  return { key: options.key, uploadId: result.UploadId }
}

export async function s3PresignParts(
  client: S3Client,
  bucket: string,
  options: {
    key: string
    uploadId: string
    partNumbers: number[]
    expiresIn?: number
    contentLengths?: Record<number, number>
  }
): Promise<MultipartPartUrl[]> {
  const expiresIn = options.expiresIn ?? 3600
  return Promise.all(
    options.partNumbers.map(async (partNumber) => ({
      partNumber,
      url: await getSignedUrl(
        client,
        new UploadPartCommand({
          Bucket: bucket,
          Key: options.key,
          UploadId: options.uploadId,
          PartNumber: partNumber,
          ContentLength: options.contentLengths?.[partNumber],
        }),
        { expiresIn }
      ),
    }))
  )
}

export async function s3CompleteMultipartUpload(
  client: S3Client,
  bucket: string,
  options: { key: string; uploadId: string; parts: MultipartPart[] }
): Promise<{ key: string; size: number }> {
  const parts = [...options.parts]
    .sort((a, b) => a.partNumber - b.partNumber)
    .map((p) => ({ PartNumber: p.partNumber, ETag: normaliseEtag(p.etag) }))

  await client.send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: options.key,
      UploadId: options.uploadId,
      MultipartUpload: { Parts: parts },
    })
  )

  const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: options.key }))
  return { key: options.key, size: Number(head.ContentLength ?? 0) }
}

export async function s3AbortMultipartUpload(
  client: S3Client,
  bucket: string,
  options: { key: string; uploadId: string }
): Promise<void> {
  await client.send(
    new AbortMultipartUploadCommand({
      Bucket: bucket,
      Key: options.key,
      UploadId: options.uploadId,
    })
  )
}
