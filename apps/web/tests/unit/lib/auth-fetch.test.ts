import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test'
import { authFetch, ApiError, clearAuthToken } from '@/lib/auth-fetch'

const originalFetch = globalThis.fetch
const mockFetch = mock(() => Promise.resolve(new Response('{}', { status: 200 })))

describe('authFetch', () => {
  beforeEach(() => {
    globalThis.fetch = mockFetch as any
    mockFetch.mockReset()
    mockFetch.mockResolvedValue(new Response('{}', { status: 200 }))
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  describe('request options', () => {
    const getCallUrl = () => (mockFetch.mock.calls[0] as any[])[0] as string
    const getCallOpts = () => (mockFetch.mock.calls[0] as any[])[1] as Record<string, any>

    it('sends request directly to the provided URL (no proxy rewrite)', async () => {
      await authFetch('https://api.example.com/curriculum/courses')
      expect(getCallUrl()).toBe('https://api.example.com/curriculum/courses')
    })

    it('sets Content-Type to application/json', async () => {
      await authFetch('/test')
      expect(getCallOpts().headers['Content-Type']).toBe('application/json')
    })

    it('sets credentials to include', async () => {
      await authFetch('/test')
      expect(getCallOpts().credentials).toBe('include')
    })

    it('merges custom headers with defaults', async () => {
      await authFetch('/test', { headers: { 'X-Custom': 'value' } })
      const headers = getCallOpts().headers as Record<string, string>
      expect(headers['X-Custom']).toBe('value')
      expect(headers['Content-Type']).toBe('application/json')
    })

    it('allows overriding Content-Type', async () => {
      await authFetch('/test', { headers: { 'Content-Type': 'text/plain' } })
      expect(getCallOpts().headers['Content-Type']).toBe('text/plain')
    })

    it('passes through method and body', async () => {
      await authFetch('/test', { method: 'POST', body: '{"key":"val"}' })
      const opts = getCallOpts()
      expect(opts.method).toBe('POST')
      expect(opts.body).toBe('{"key":"val"}')
    })

    it('attaches AbortSignal for timeout', async () => {
      await authFetch('/test')
      expect(getCallOpts().signal).toBeInstanceOf(AbortSignal)
    })
  })

  describe('error classification', () => {
    it('throws ApiError type=server for 500', async () => {
      mockFetch.mockResolvedValue(new Response('', { status: 500 }))
      try {
        await authFetch('/test')
        expect.unreachable('should throw')
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError)
        expect((e as ApiError).type).toBe('server')
        expect((e as ApiError).status).toBe(500)
      }
    })

    it('throws ApiError type=server for 502', async () => {
      mockFetch.mockResolvedValue(new Response('', { status: 502 }))
      try {
        await authFetch('/test')
        expect.unreachable('should throw')
      } catch (e) {
        expect((e as ApiError).type).toBe('server')
        expect((e as ApiError).status).toBe(502)
      }
    })

    it('does NOT throw for 4xx — caller handles them', async () => {
      for (const status of [400, 401, 403, 404, 422]) {
        mockFetch.mockResolvedValue(new Response('', { status }))
        const response = await authFetch('/test')
        expect(response.status).toBe(status)
      }
    })

    it('throws ApiError type=timeout on AbortError', async () => {
      mockFetch.mockRejectedValue(Object.assign(new Error('aborted'), { name: 'AbortError' }))
      try {
        await authFetch('/test')
        expect.unreachable('should throw')
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError)
        expect((e as ApiError).type).toBe('timeout')
        expect((e as ApiError).message).toContain('timed out')
      }
    })

    it('throws ApiError type=cors for fetch TypeError', async () => {
      mockFetch.mockRejectedValue(new TypeError('Failed to fetch'))
      try {
        await authFetch('/test')
        expect.unreachable('should throw')
      } catch (e) {
        expect((e as ApiError).type).toBe('cors')
      }
    })

    it('throws ApiError type=network for generic errors', async () => {
      mockFetch.mockRejectedValue(new Error('ECONNREFUSED'))
      try {
        await authFetch('/test')
        expect.unreachable('should throw')
      } catch (e) {
        expect((e as ApiError).type).toBe('network')
        expect((e as ApiError).message).toContain('ECONNREFUSED')
      }
    })
  })

  describe('signal forwarding', () => {
    it('respects caller-provided pre-aborted signal', async () => {
      const controller = new AbortController()
      controller.abort()
      mockFetch.mockRejectedValue(Object.assign(new Error('aborted'), { name: 'AbortError' }))

      await expect(authFetch('/test', { signal: controller.signal })).rejects.toThrow()
    })
  })
})

describe('ApiError', () => {
  it('sets name, type, message, and status', () => {
    const err = new ApiError('server', 'Internal error', 500)
    expect(err.name).toBe('ApiError')
    expect(err.type).toBe('server')
    expect(err.message).toBe('Internal error')
    expect(err.status).toBe(500)
    expect(err).toBeInstanceOf(Error)
  })

  it('status is optional', () => {
    expect(new ApiError('timeout', 'timed out').status).toBeUndefined()
  })
})

describe('clearAuthToken', () => {
  it('sets expiry cookies to clear auth_token', () => {
    const origDoc = globalThis.document
    const written: string[] = []
    ;(globalThis as any).document = {
      get cookie() { return '' },
      set cookie(val: string) { written.push(val) },
    }

    clearAuthToken()
    expect(written.length).toBeGreaterThanOrEqual(2)
    expect(written[0]).toContain('auth_token=')
    expect(written[0]).toContain('expires=Thu, 01 Jan 1970')
    expect(written[1]).toContain('Secure')
    expect(written[1]).toContain('SameSite=None')

    ;(globalThis as any).document = origDoc
  })

  it('is safe to call on server (no document)', () => {
    const origDoc = globalThis.document
    ;(globalThis as any).document = undefined
    expect(() => clearAuthToken()).not.toThrow()
    ;(globalThis as any).document = origDoc
  })
})
