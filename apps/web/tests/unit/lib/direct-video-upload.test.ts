import { describe, it, expect } from 'bun:test'
import {
  DirectUploadError,
  uploadVideoDirect,
  type ApiPost,
  type PutPart,
} from '@/lib/direct-video-upload'

const MiB = 1024 * 1024

function fakeFile(size: number, name = 'lesson.mp4', type = 'video/mp4'): File {
  return new File([new Uint8Array(size)], name, { type })
}

function fakeApi(partSize: number, partCount: number, overrides: Partial<Record<string, any>> = {}) {
  const calls: { path: string; body: any }[] = []
  const api: ApiPost = async (path, rawBody) => {
    const body = rawBody as any
    calls.push({ path, body })
    if (overrides[path]) return overrides[path](body)
    switch (path) {
      case '/video/uploads':
        return { ok: true, status: 200, data: { uploadToken: 'tok', partSize, partCount } }
      case '/video/uploads/parts':
        return {
          ok: true,
          status: 200,
          data: { urls: body.partNumbers.map((n: number) => ({ partNumber: n, url: `https://s3/p${n}` })) },
        }
      case '/video/uploads/complete':
        return {
          ok: true,
          status: 200,
          data: { source: { id: 's', kind: 's3', url: 'https://s3/obj' }, sources: [{ id: 's', kind: 's3', url: 'https://s3/obj' }] },
        }
      default:
        return { ok: true, status: 200, data: {} }
    }
  }
  return { api, calls }
}

describe('uploadVideoDirect', () => {
  it('uploads every part, sends ETags in order and returns the new sources', async () => {
    const { api, calls } = fakeApi(5 * MiB, 3)
    const put: PutPart = async (url, body, { onProgress }) => {
      onProgress?.(body.size)
      return `"etag-${url.slice(-1)}"`
    }
    const progress: number[] = []
    const res = await uploadVideoDirect(9, fakeFile(12 * MiB), {
      apiPost: api,
      putPart: put,
      onProgress: (f) => progress.push(f),
    })

    expect(res.sources[0]!.kind).toBe('s3')
    expect(calls[0]).toEqual({
      path: '/video/uploads',
      body: { lessonId: 9, fileName: 'lesson.mp4', mimeType: 'video/mp4', size: 12 * MiB },
    })
    const complete = calls.find((c) => c.path === '/video/uploads/complete')!
    expect(complete.body.parts.sort((a: any, b: any) => a.partNumber - b.partNumber)).toEqual([
      { partNumber: 1, etag: '"etag-1"' },
      { partNumber: 2, etag: '"etag-2"' },
      { partNumber: 3, etag: '"etag-3"' },
    ])
    expect(progress.at(-1)).toBe(1)
    // URLs are signed in batches, not one request per part.
    expect(calls.filter((c) => c.path === '/video/uploads/parts').length).toBeLessThan(3)
  })

  it('slices the file by partSize (last part shorter)', async () => {
    const { api } = fakeApi(5 * MiB, 3)
    const sizes: number[] = []
    await uploadVideoDirect(1, fakeFile(12 * MiB), {
      apiPost: api,
      concurrency: 1,
      putPart: async (_u, body) => {
        sizes.push(body.size)
        return '"e"'
      },
    })
    expect(sizes).toEqual([5 * MiB, 5 * MiB, 2 * MiB])
  })

  it('retries a failed part with a freshly signed URL', async () => {
    const { api, calls } = fakeApi(5 * MiB, 1)
    let attempts = 0
    await uploadVideoDirect(1, fakeFile(MiB), {
      apiPost: api,
      retries: 2,
      putPart: async () => {
        attempts++
        if (attempts === 1) throw new Error('HTTP 500')
        return '"e"'
      },
    })
    expect(attempts).toBe(2)
    expect(calls.filter((c) => c.path === '/video/uploads/parts').length).toBe(2)
  })

  it('reports "unsupported" so the caller can fall back to the API upload', async () => {
    const { api } = fakeApi(5 * MiB, 1, {
      '/video/uploads': () => ({ ok: false, status: 501, data: { code: 'MULTIPART_UNSUPPORTED', error: 'no' } }),
    })
    const err = await uploadVideoDirect(1, fakeFile(MiB), { apiPost: api, putPart: async () => '"e"' }).catch((e) => e)
    expect(err).toBeInstanceOf(DirectUploadError)
    expect(err.code).toBe('unsupported')
  })

  it('surfaces a bucket CORS problem and aborts the multipart upload', async () => {
    const { api, calls } = fakeApi(5 * MiB, 2)
    const err = await uploadVideoDirect(1, fakeFile(6 * MiB), {
      apiPost: api,
      retries: 3,
      putPart: async () => {
        throw new DirectUploadError('cors', 'blocked by CORS')
      },
    }).catch((e) => e)
    expect(err.code).toBe('cors')
    expect(calls.some((c) => c.path === '/video/uploads/abort')).toBe(true)
    expect(calls.some((c) => c.path === '/video/uploads/complete')).toBe(false)
  })

  it('stops on cancel', async () => {
    const { api, calls } = fakeApi(5 * MiB, 2)
    const controller = new AbortController()
    const err = await uploadVideoDirect(1, fakeFile(6 * MiB), {
      apiPost: api,
      signal: controller.signal,
      concurrency: 1,
      putPart: async () => {
        controller.abort()
        throw new DirectUploadError('aborted', 'Upload cancelled')
      },
    }).catch((e) => e)
    expect(err.code).toBe('aborted')
    expect(calls.some((c) => c.path === '/video/uploads/abort')).toBe(true)
  })
})
