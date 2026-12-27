/**
 * Direct (browser -> bucket) upload of a lesson video file.
 *
 * The API only signs S3 multipart part URLs; the file goes straight to the
 * bucket in parts, a few in parallel, each retried on failure. This is what
 * makes large mp4 uploads work without Bunny (RU region on Timeweb S3, or a
 * Community school with its own bucket): the API-proxied /upload path is
 * capped far below a typical lesson video.
 *
 * Bucket CORS must allow PUT from this origin and expose the ETag header.
 */

import type { VideoSource } from '@/app/api/video'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001'

export type DirectUploadErrorCode =
  | 'unsupported' // storage cannot do multipart: caller may fall back to /upload
  | 'cors' // bucket CORS blocks the PUT or hides ETag
  | 'aborted'
  | 'failed'

export class DirectUploadError extends Error {
  code: DirectUploadErrorCode
  constructor(code: DirectUploadErrorCode, message: string) {
    super(message)
    this.name = 'DirectUploadError'
    this.code = code
  }
}

export interface DirectUploadResult {
  source: VideoSource
  sources: VideoSource[]
}

/** PUT one part, resolve with its ETag. */
export type PutPart = (
  url: string,
  body: Blob,
  options: { signal?: AbortSignal; onProgress?: (loaded: number) => void }
) => Promise<string>

/** JSON POST to the API, returns { ok, status, data }. */
export type ApiPost = (
  path: string,
  body: unknown,
  timeoutMs?: number
) => Promise<{ ok: boolean; status: number; data: any }>

export interface DirectUploadOptions {
  onProgress?: (fraction: number) => void
  signal?: AbortSignal
  label?: string
  concurrency?: number
  retries?: number
  /** Injected in tests. */
  putPart?: PutPart
  apiPost?: ApiPost
}

const defaultApiPost: ApiPost = async (path, body, timeoutMs) => {
  const { authFetch } = await import('@/lib/auth-fetch')
  const res = await authFetch(`${API_URL}${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    ...(timeoutMs !== undefined ? { timeoutMs } : {}),
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

const xhrPutPart: PutPart = (url, body, { signal, onProgress }) =>
  new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.upload.onprogress = (e) => onProgress?.(e.loaded)
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const etag = xhr.getResponseHeader('ETag')
        if (!etag) {
          reject(
            new DirectUploadError(
              'cors',
              'Storage accepted the part but hid its ETag. Add "ETag" to ExposeHeaders in the bucket CORS settings.'
            )
          )
          return
        }
        resolve(etag)
      } else {
        reject(new Error(`Part upload failed (HTTP ${xhr.status})`))
      }
    }
    // Status 0 with no response: blocked by CORS or the network dropped.
    xhr.onerror = () => reject(new DirectUploadError('cors', 'Upload to storage was blocked (check bucket CORS or network)'))
    xhr.onabort = () => reject(new DirectUploadError('aborted', 'Upload cancelled'))
    if (signal) {
      if (signal.aborted) {
        xhr.abort()
        return
      }
      signal.addEventListener('abort', () => xhr.abort(), { once: true })
    }
    xhr.send(body)
  })

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function uploadVideoDirect(
  lessonId: number,
  file: File,
  options: DirectUploadOptions = {}
): Promise<DirectUploadResult> {
  const apiPost = options.apiPost ?? defaultApiPost
  const putPart = options.putPart ?? xhrPutPart
  const concurrency = Math.max(1, options.concurrency ?? 4)
  const retries = Math.max(0, options.retries ?? 3)
  const { signal } = options

  const init = await apiPost('/video/uploads', {
    lessonId,
    fileName: file.name,
    mimeType: file.type || 'video/mp4',
    size: file.size,
  })
  if (!init.ok) {
    if (init.status === 501 || init.data?.code === 'MULTIPART_UNSUPPORTED') {
      throw new DirectUploadError('unsupported', init.data?.error || 'Direct upload not supported')
    }
    throw new DirectUploadError('failed', init.data?.error || 'Failed to start upload')
  }
  const { uploadToken, partSize, partCount } = init.data as {
    uploadToken: string
    partSize: number
    partCount: number
  }

  const abortRemote = () => apiPost('/video/uploads/abort', { uploadToken }).catch(() => undefined)

  const loadedByPart = new Map<number, number>()
  const report = () => {
    if (!options.onProgress) return
    let loaded = 0
    for (const v of loadedByPart.values()) loaded += v
    options.onProgress(Math.min(1, loaded / file.size))
  }

  const etags = new Map<number, string>()
  const urls = new Map<number, string>()
  const pending = Array.from({ length: partCount }, (_, i) => i + 1)

  // Parts whose URL is being signed right now, so parallel workers share one request.
  const signing = new Map<number, Promise<void>>()

  async function urlFor(partNumber: number): Promise<string> {
    for (;;) {
      const cached = urls.get(partNumber)
      if (cached) return cached
      const inflight = signing.get(partNumber)
      if (inflight) {
        await inflight
        if (!urls.has(partNumber)) throw new DirectUploadError('failed', 'Storage did not sign the part')
        continue
      }
      // Sign this part plus the next not-yet-signed ones in one request.
      const batch = [
        partNumber,
        ...pending.filter((n) => n !== partNumber && !etags.has(n) && !urls.has(n) && !signing.has(n)),
      ].slice(0, 20)
      const request = (async () => {
        const res = await apiPost('/video/uploads/parts', { uploadToken, partNumbers: batch })
        if (!res.ok) throw new DirectUploadError('failed', res.data?.error || 'Failed to sign upload')
        for (const u of res.data.urls as { partNumber: number; url: string }[]) urls.set(u.partNumber, u.url)
      })()
      for (const n of batch) signing.set(n, request)
      try {
        await request
      } finally {
        for (const n of batch) signing.delete(n)
      }
    }
  }

  async function uploadPart(partNumber: number) {
    const start = (partNumber - 1) * partSize
    const blob = file.slice(start, Math.min(file.size, start + partSize))
    for (let attempt = 0; ; attempt++) {
      if (signal?.aborted) throw new DirectUploadError('aborted', 'Upload cancelled')
      try {
        const url = await urlFor(partNumber)
        const etag = await putPart(url, blob, {
          signal,
          onProgress: (loaded) => {
            loadedByPart.set(partNumber, loaded)
            report()
          },
        })
        loadedByPart.set(partNumber, blob.size)
        report()
        etags.set(partNumber, etag)
        return
      } catch (error) {
        loadedByPart.set(partNumber, 0)
        const code = error instanceof DirectUploadError ? error.code : null
        // Retry transient failures. A CORS failure on the very first part is
        // a misconfigured bucket; retrying it only delays the real message.
        const retriable = code !== 'aborted' && !(code === 'cors' && etags.size === 0 && attempt >= 1)
        if (!retriable || attempt >= retries) throw error
        // Signed URLs may have expired during a long upload: re-sign on retry.
        urls.delete(partNumber)
        await sleep(500 * 2 ** attempt)
      }
    }
  }

  try {
    const queue = [...pending]
    let failure: unknown = null
    const workers = Array.from({ length: Math.min(concurrency, partCount) }, async () => {
      while (queue.length > 0 && !failure) {
        const n = queue.shift()!
        try {
          await uploadPart(n)
        } catch (error) {
          failure = failure ?? error
        }
      }
    })
    await Promise.all(workers)
    if (failure) throw failure

    const parts = [...etags.entries()].map(([partNumber, etag]) => ({ partNumber, etag }))
    // Completing a multi-GB upload can take the store a while.
    const done = await apiPost('/video/uploads/complete', { uploadToken, parts, label: options.label }, 180_000)
    if (!done.ok) throw new DirectUploadError('failed', done.data?.error || 'Failed to complete upload')
    options.onProgress?.(1)
    return { source: done.data.source, sources: done.data.sources }
  } catch (error) {
    void abortRemote()
    if (error instanceof DirectUploadError) throw error
    throw new DirectUploadError('failed', error instanceof Error ? error.message : 'Upload failed')
  }
}
