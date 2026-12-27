import { describe, it, expect } from 'bun:test'
import * as jwt from 'jsonwebtoken'
import {
  MAX_DIRECT_VIDEO_BYTES,
  MAX_PART_URLS_PER_REQUEST,
  signUploadToken,
  validateCompletedParts,
  validateInitRequest,
  validatePartNumbers,
  verifyUploadToken,
  type DirectUploadClaims,
} from '../../../src/lib/video/direct-upload'
import { partLength, planParts, S3_MAX_PARTS, S3_MIN_PART_SIZE, supportsMultipart } from '../../../src/lib/storage/providers/s3-multipart'
import { S3Provider } from '../../../src/lib/storage/providers/s3-provider'

const SECRET = 'test-secret-key-at-least-32-characters-long'
const MiB = 1024 * 1024

const claims: DirectUploadClaims = {
  tenantId: 't1',
  lessonId: 7,
  key: 'cosmic-lms/lesson/7/videoMirror/1_a.mp4',
  uploadId: 'up-1',
  mimeType: 'video/mp4',
  fileName: 'a.mp4',
  size: 40 * MiB,
  partSize: 16 * MiB,
  partCount: 3,
}

describe('validateInitRequest', () => {
  const ok = { lessonId: 7, fileName: 'lesson.mp4', mimeType: 'video/mp4', size: 123 }

  it('accepts a normal mp4', () => {
    expect(validateInitRequest(ok)).toEqual({ ok: true, value: ok })
    expect(validateInitRequest({ ...ok, lessonId: '7', mimeType: 'VIDEO/MP4' })).toEqual({ ok: true, value: ok })
  })

  it('rejects non-video, missing fields and oversize files', () => {
    expect(validateInitRequest({ ...ok, mimeType: 'application/pdf' }).ok).toBe(false)
    expect(validateInitRequest({ ...ok, mimeType: 'video/quicktime' }).ok).toBe(false)
    expect(validateInitRequest({ ...ok, lessonId: 'x' }).ok).toBe(false)
    expect(validateInitRequest({ ...ok, fileName: ' ' }).ok).toBe(false)
    expect(validateInitRequest({ ...ok, size: 0 }).ok).toBe(false)
    expect(validateInitRequest({ ...ok, size: '5' }).ok).toBe(false)
    expect(validateInitRequest({ ...ok, size: MAX_DIRECT_VIDEO_BYTES + 1 }).ok).toBe(false)
    expect(validateInitRequest(null).ok).toBe(false)
  })
})

describe('planParts', () => {
  it('uses 16 MiB parts by default', () => {
    expect(planParts(40 * MiB)).toEqual({ partSize: 16 * MiB, partCount: 3 })
    expect(planParts(1)).toEqual({ partSize: 16 * MiB, partCount: 1 })
  })

  it('never goes below the S3 minimum part size', () => {
    expect(planParts(20 * MiB, 1 * MiB).partSize).toBe(S3_MIN_PART_SIZE)
  })

  it('grows parts to stay within 10 000 parts', () => {
    const size = 200 * 1024 * MiB // 200 GiB
    const { partSize, partCount } = planParts(size)
    expect(partCount).toBeLessThanOrEqual(S3_MAX_PARTS)
    expect(partSize % MiB).toBe(0)
    expect(partSize * partCount).toBeGreaterThanOrEqual(size)
  })

  it('rejects nonsense sizes', () => {
    expect(() => planParts(0)).toThrow()
    expect(() => planParts(NaN)).toThrow()
  })
})

describe('upload token', () => {
  it('round-trips for the same tenant', () => {
    const token = signUploadToken(claims, SECRET)
    expect(verifyUploadToken(token, SECRET, 't1')).toEqual(claims)
  })

  it('is rejected for another tenant, a tampered token or another secret', () => {
    const token = signUploadToken(claims, SECRET)
    expect(verifyUploadToken(token, SECRET, 't2')).toBeNull()
    expect(verifyUploadToken(token + 'x', SECRET, 't1')).toBeNull()
    expect(verifyUploadToken(token, SECRET + '-other', 't1')).toBeNull()
    expect(verifyUploadToken(undefined, SECRET, 't1')).toBeNull()
  })

  it('is not signed with JWT_SECRET itself, so it can never pass as a session token', () => {
    const token = signUploadToken(claims, SECRET)
    expect(() => jwt.verify(token, SECRET)).toThrow()
  })

  it('a session-style token signed with JWT_SECRET is not an upload token', () => {
    const forged = jwt.sign({ ...claims }, SECRET, { audience: 'video-direct-upload' })
    expect(verifyUploadToken(forged, SECRET, 't1')).toBeNull()
  })
})

describe('part validation', () => {
  it('part numbers must be within the planned range', () => {
    expect(validatePartNumbers([1, 2, 2], 3)).toEqual({ ok: true, value: [1, 2] })
    expect(validatePartNumbers([0], 3).ok).toBe(false)
    expect(validatePartNumbers([4], 3).ok).toBe(false)
    expect(validatePartNumbers([1.5], 3).ok).toBe(false)
    expect(validatePartNumbers([], 3).ok).toBe(false)
    const many = Array.from({ length: MAX_PART_URLS_PER_REQUEST + 1 }, (_, i) => i + 1)
    expect(validatePartNumbers(many, 1000).ok).toBe(false)
  })

  it('completion needs every part exactly once with an etag', () => {
    const parts = [1, 2, 3].map((n) => ({ partNumber: n, etag: `"e${n}"` }))
    expect(validateCompletedParts(parts, 3)).toEqual({ ok: true, value: parts })
    expect(validateCompletedParts(parts.slice(0, 2), 3).ok).toBe(false)
    expect(validateCompletedParts([...parts, parts[0]], 3).ok).toBe(false)
    expect(validateCompletedParts([{ partNumber: 1, etag: '' }], 1).ok).toBe(false)
    expect(validateCompletedParts('x', 1).ok).toBe(false)
  })
})

describe('S3Provider multipart (community / Brainy buckets)', () => {
  const provider = new S3Provider({
    endpoint: 'https://s3.timeweb.cloud',
    region: 'ru-1',
    bucket: 'school',
    accessKeyId: 'AK',
    secretAccessKey: 'SK',
  })

  it('implements the multipart contract', () => {
    expect(supportsMultipart(provider)).toBe(true)
    expect(supportsMultipart({})).toBe(false)
    expect(supportsMultipart(null)).toBe(false)
  })

  it('presigns plain UploadPart URLs (no SDK-default checksum params)', async () => {
    const [{ url }] = await provider.getMultipartPartUrls({
      key: 'cosmic-lms/lesson/7/videoMirror/1_a.mp4',
      uploadId: 'UP',
      partNumbers: [1],
    })
    const u = new URL(url)
    expect(u.host).toBe('s3.timeweb.cloud')
    expect(u.pathname).toBe('/school/cosmic-lms/lesson/7/videoMirror/1_a.mp4')
    expect(u.searchParams.get('partNumber')).toBe('1')
    expect(u.searchParams.get('uploadId')).toBe('UP')
    expect(url).not.toContain('x-amz-checksum')
    expect(url).not.toContain('x-amz-sdk-checksum-algorithm')
  })
})

describe('part size binding', () => {
  it('partLength: full parts, then the remainder', () => {
    expect([1, 2, 3].map((n) => partLength(12 * MiB, 5 * MiB, n))).toEqual([5 * MiB, 5 * MiB, 2 * MiB])
  })

  it('S3Provider signs Content-Length into part URLs', async () => {
    const provider = new S3Provider({ endpoint: 'https://s3.timeweb.cloud', bucket: 'b', accessKeyId: 'A', secretAccessKey: 'S' })
    const [{ url }] = await provider.getMultipartPartUrls({
      key: 'k', uploadId: 'U', partNumbers: [1], contentLengths: { 1: 5 * MiB },
    })
    expect(new URL(url).searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;host')
  })
})
