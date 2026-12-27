/**
 * Direct (browser -> bucket) multipart uploads of lesson video files.
 *
 * The API signs, the browser uploads. State between the init / parts /
 * complete calls travels in a signed token instead of a DB table: the client
 * cannot point a completion at another tenant's key or lesson, and nothing is
 * left to clean up server-side if the tab is closed (S3 lifecycle rules should
 * abort stale multipart uploads; see the storage docs).
 */

import { createHmac } from 'crypto'
import * as jwt from 'jsonwebtoken'
import { planParts } from '../storage/providers/s3-multipart'

/** What lesson video files may be uploaded directly. Browsers play these inline. */
export const DIRECT_VIDEO_MIME_TYPES = ['video/mp4', 'video/webm', 'video/ogg'] as const

/** Per-file cap. Far above what the API-proxied /upload path can carry (Bun: 128 MB). */
export const MAX_DIRECT_VIDEO_BYTES = 5 * 1024 * 1024 * 1024

/** Storage field the files are recorded under (shared with the legacy mirror upload). */
export const VIDEO_SOURCE_FIELD = 'videoMirror'

/** Part URLs signed per request; the client asks again for the next batch. */
export const MAX_PART_URLS_PER_REQUEST = 100

const TOKEN_AUDIENCE = 'video-direct-upload'
const TOKEN_TTL_SECONDS = 24 * 60 * 60

export interface DirectUploadClaims {
  tenantId: string
  lessonId: number
  key: string
  uploadId: string
  mimeType: string
  fileName: string
  size: number
  partSize: number
  partCount: number
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string }

export function validateInitRequest(body: unknown): ValidationResult<{
  lessonId: number
  fileName: string
  mimeType: string
  size: number
}> {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const lessonId = typeof b.lessonId === 'number' ? b.lessonId : parseInt(String(b.lessonId ?? ''), 10)
  const fileName = typeof b.fileName === 'string' ? b.fileName.trim() : ''
  const mimeType = typeof b.mimeType === 'string' ? b.mimeType.trim().toLowerCase() : ''
  const size = typeof b.size === 'number' ? b.size : NaN

  if (!Number.isInteger(lessonId) || lessonId <= 0) return { ok: false, error: 'lessonId required' }
  if (!fileName) return { ok: false, error: 'fileName required' }
  if (!(DIRECT_VIDEO_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return {
      ok: false,
      error: `Unsupported video type: ${mimeType || 'unknown'}. Allowed: ${DIRECT_VIDEO_MIME_TYPES.join(', ')}`,
    }
  }
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: 'size required' }
  if (size > MAX_DIRECT_VIDEO_BYTES) {
    return {
      ok: false,
      error: `File too large. Maximum video size: ${MAX_DIRECT_VIDEO_BYTES / 1024 / 1024 / 1024} GB`,
    }
  }
  return { ok: true, value: { lessonId, fileName, mimeType, size } }
}

export function planDirectUpload(size: number) {
  return planParts(size)
}

/**
 * Sign with a key derived from the app secret, never the secret itself: the
 * auth middleware verifies session JWTs with JWT_SECRET and no audience, so an
 * upload token signed with it would also pass as a (broken) session token.
 */
function uploadKey(secret: string): string {
  return createHmac('sha256', secret).update(TOKEN_AUDIENCE).digest('hex')
}

export function signUploadToken(claims: DirectUploadClaims, secret: string): string {
  return jwt.sign({ ...claims }, uploadKey(secret), {
    audience: TOKEN_AUDIENCE,
    expiresIn: TOKEN_TTL_SECONDS,
    algorithm: 'HS256',
  })
}

/** Null when the token is invalid, expired, or minted for another tenant. */
export function verifyUploadToken(
  token: unknown,
  secret: string,
  tenantId: string
): DirectUploadClaims | null {
  if (typeof token !== 'string' || !token) return null
  try {
    const decoded = jwt.verify(token, uploadKey(secret), {
      audience: TOKEN_AUDIENCE,
      algorithms: ['HS256'],
    }) as jwt.JwtPayload & Partial<DirectUploadClaims>
    if (
      decoded.tenantId !== tenantId ||
      typeof decoded.key !== 'string' ||
      typeof decoded.uploadId !== 'string' ||
      typeof decoded.lessonId !== 'number' ||
      typeof decoded.partCount !== 'number'
    ) {
      return null
    }
    return {
      tenantId: decoded.tenantId,
      lessonId: decoded.lessonId,
      key: decoded.key,
      uploadId: decoded.uploadId,
      mimeType: String(decoded.mimeType ?? ''),
      fileName: String(decoded.fileName ?? ''),
      size: Number(decoded.size ?? 0),
      partSize: Number(decoded.partSize ?? 0),
      partCount: decoded.partCount,
    }
  } catch {
    return null
  }
}

export function validatePartNumbers(raw: unknown, partCount: number): ValidationResult<number[]> {
  if (!Array.isArray(raw) || raw.length === 0) return { ok: false, error: 'partNumbers required' }
  if (raw.length > MAX_PART_URLS_PER_REQUEST) {
    return { ok: false, error: `At most ${MAX_PART_URLS_PER_REQUEST} parts per request` }
  }
  const nums = raw.map((n) => (typeof n === 'number' ? n : NaN))
  if (nums.some((n) => !Number.isInteger(n) || n < 1 || n > partCount)) {
    return { ok: false, error: `partNumbers must be integers in 1..${partCount}` }
  }
  return { ok: true, value: [...new Set(nums)] }
}

/** Every part 1..partCount exactly once, each with an ETag. */
export function validateCompletedParts(
  raw: unknown,
  partCount: number
): ValidationResult<{ partNumber: number; etag: string }[]> {
  if (!Array.isArray(raw)) return { ok: false, error: 'parts required' }
  const parts = raw.map((p) => ({
    partNumber: typeof p?.partNumber === 'number' ? p.partNumber : NaN,
    etag: typeof p?.etag === 'string' ? p.etag : '',
  }))
  const seen = new Set<number>()
  for (const p of parts) {
    if (!Number.isInteger(p.partNumber) || p.partNumber < 1 || p.partNumber > partCount || !p.etag) {
      return { ok: false, error: 'Each part needs partNumber in range and an etag' }
    }
    seen.add(p.partNumber)
  }
  if (seen.size !== partCount || parts.length !== partCount) {
    return { ok: false, error: `Expected ${partCount} parts, got ${parts.length}` }
  }
  return { ok: true, value: parts }
}
