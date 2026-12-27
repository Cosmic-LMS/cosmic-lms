import { describe, it, expect, beforeEach, mock, spyOn } from 'bun:test'
import { BunnyStreamProvider } from '../../../src/lib/video/providers/bunny-provider'
import type { BunnyProviderConfig } from '../../../src/lib/video/providers/bunny-provider'

// Bun's mock<T>() doesn't include the `preconnect` method that lib.dom.d.ts now
// requires on `typeof fetch`. Cast through unknown to satisfy the global signature.
const mockFetch = (impl: () => Promise<unknown>) => mock(impl) as unknown as typeof fetch

describe('BunnyStreamProvider', () => {
  let provider: BunnyStreamProvider
  let config: BunnyProviderConfig

  beforeEach(() => {
    config = {
      libraryId: '12345',
      apiKey: 'test-api-key-secret',
      pullZone: 'vz-abc123-456',
    }
    provider = new BunnyStreamProvider(config)
  })

  describe('constructor', () => {
    it('should initialize with config', () => {
      expect(provider).toBeDefined()
      expect(provider.name).toBe('bunny-stream')
    })
  })

  describe('getTusEndpoint', () => {
    it('should return correct TUS endpoint', () => {
      const endpoint = provider.getTusEndpoint('video-guid-123')
      expect(endpoint).toBe('https://video.bunnycdn.com/tusupload')
    })
  })

  describe('getTusHeaders', () => {
    it('should return all required headers', () => {
      const expirationTime = Math.floor(Date.now() / 1000) + 3600
      const headers = provider.getTusHeaders('video-guid-123', expirationTime)

      expect(headers).toHaveProperty('AuthorizationSignature')
      expect(headers).toHaveProperty('AuthorizationExpire')
      expect(headers).toHaveProperty('VideoId')
      expect(headers).toHaveProperty('LibraryId')

      expect(headers.VideoId).toBe('video-guid-123')
      expect(headers.LibraryId).toBe('12345')
      expect(headers.AuthorizationExpire).toBe(expirationTime.toString())
      expect(headers.AuthorizationSignature).toHaveLength(64) // SHA256 hex
    })

    it('should generate consistent signatures', () => {
      const expirationTime = 1700000000
      const headers1 = provider.getTusHeaders('video-123', expirationTime)
      const headers2 = provider.getTusHeaders('video-123', expirationTime)

      expect(headers1.AuthorizationSignature).toBe(headers2.AuthorizationSignature)
    })

    it('should generate different signatures for different videos', () => {
      const expirationTime = 1700000000
      const headers1 = provider.getTusHeaders('video-123', expirationTime)
      const headers2 = provider.getTusHeaders('video-456', expirationTime)

      expect(headers1.AuthorizationSignature).not.toBe(headers2.AuthorizationSignature)
    })
  })

  describe('getPlaybackUrl', () => {
    it('should return correct HLS URL', () => {
      const url = provider.getPlaybackUrl('video-guid-123')
      expect(url).toBe('https://vz-abc123-456.b-cdn.net/video-guid-123/playlist.m3u8')
    })

    it('should handle pullZone with .b-cdn.net suffix', () => {
      const providerWithSuffix = new BunnyStreamProvider({
        ...config,
        pullZone: 'vz-abc123-456.b-cdn.net',
      })
      const url = providerWithSuffix.getPlaybackUrl('video-guid-123')
      expect(url).toBe('https://vz-abc123-456.b-cdn.net/video-guid-123/playlist.m3u8')
    })

    it('should handle pullZone with duplicate .b-cdn.net suffix', () => {
      const providerWithDuplicate = new BunnyStreamProvider({
        ...config,
        pullZone: 'vz-abc123-456.b-cdn.net.b-cdn.net',
      })
      const url = providerWithDuplicate.getPlaybackUrl('video-guid-123')
      expect(url).toBe('https://vz-abc123-456.b-cdn.net/video-guid-123/playlist.m3u8')
    })
  })

  describe('getThumbnailUrl', () => {
    it('should return correct thumbnail URL', () => {
      const url = provider.getThumbnailUrl('video-guid-123')
      expect(url).toBe('https://vz-abc123-456.b-cdn.net/video-guid-123/thumbnail.jpg')
    })
  })

  describe('createVideo', () => {
    it('should return success structure on successful creation', async () => {
      // Mock fetch for this test
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ guid: 'new-video-guid' }),
        } as Response)
      )

      try {
        const result = await provider.createVideo('Test Video')

        expect(result.success).toBe(true)
        expect(result.videoId).toBe('new-video-guid')
        expect(result.tusEndpoint).toBe('https://video.bunnycdn.com/tusupload')
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should return error on API failure', async () => {
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: false,
          status: 401,
          text: () => Promise.resolve('Unauthorized'),
        } as Response)
      )

      try {
        const result = await provider.createVideo('Test Video')

        expect(result.success).toBe(false)
        expect(result.error).toContain('401')
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should handle network errors gracefully', async () => {
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch(() => Promise.reject(new Error('Network error')))

      try {
        const result = await provider.createVideo('Test Video')

        expect(result.success).toBe(false)
        expect(result.error).toBe('Network error')
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })

  describe('getStatus', () => {
    it('should map Bunny status codes correctly', async () => {
      const originalFetch = globalThis.fetch

      // Test finished status (4)
      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              guid: 'video-123',
              status: 4, // FINISHED
              length: 120,
              storageSize: 50000000,
              encodeProgress: 100,
              availableResolutions: '720p,1080p',
              thumbnailFileName: 'thumbnail.jpg',
            }),
        } as Response)
      )

      try {
        const status = await provider.getStatus('video-123')

        expect(status.status).toBe('finished')
        expect(status.duration).toBe(120)
        expect(status.storageSize).toBe(50000000)
        expect(status.progress).toBe(100)
        expect(status.resolutions).toEqual(['720p', '1080p'])
        expect(status.hlsUrl).toBe(
          'https://vz-abc123-456.b-cdn.net/video-123/playlist.m3u8'
        )
        expect(status.thumbnailUrl).toBe(
          'https://vz-abc123-456.b-cdn.net/video-123/thumbnail.jpg'
        )
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should map processing status correctly', async () => {
      const originalFetch = globalThis.fetch

      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              guid: 'video-123',
              status: 2, // PROCESSING
              encodeProgress: 45,
            }),
        } as Response)
      )

      try {
        const status = await provider.getStatus('video-123')
        expect(status.status).toBe('processing')
        expect(status.progress).toBe(45)
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should map transcoding status to encoding', async () => {
      const originalFetch = globalThis.fetch

      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              guid: 'video-123',
              status: 3, // TRANSCODING
              encodeProgress: 75,
            }),
        } as Response)
      )

      try {
        const status = await provider.getStatus('video-123')
        expect(status.status).toBe('encoding')
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should return failed status on API error', async () => {
      const originalFetch = globalThis.fetch

      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: false,
          status: 404,
        } as Response)
      )

      try {
        const status = await provider.getStatus('video-123')
        expect(status.status).toBe('failed')
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })

  describe('deleteVideo', () => {
    it('should return success on successful deletion', async () => {
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: true,
        } as Response)
      )

      try {
        const result = await provider.deleteVideo('video-123')
        expect(result.success).toBe(true)
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should return error on deletion failure', async () => {
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: false,
          text: () => Promise.resolve('Video not found'),
        } as Response)
      )

      try {
        const result = await provider.deleteVideo('video-123')
        expect(result.success).toBe(false)
        expect(result.error).toContain('Video not found')
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })

  describe('verify', () => {
    it('should return true on successful verification', async () => {
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: true,
        } as Response)
      )

      try {
        const isValid = await provider.verify()
        expect(isValid).toBe(true)
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should return false on verification failure', async () => {
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: false,
        } as Response)
      )

      try {
        const isValid = await provider.verify()
        expect(isValid).toBe(false)
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })

  describe('getOrCreateCollection', () => {
    it('should return existing collection if found', async () => {
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              items: [{ name: 'tenant-123', guid: 'collection-guid' }],
            }),
        } as Response)
      )

      try {
        const collectionId = await provider.getOrCreateCollection('tenant-123')
        expect(collectionId).toBe('collection-guid')
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should create collection if not found', async () => {
      const originalFetch = globalThis.fetch
      let callCount = 0
      globalThis.fetch = mockFetch(() => {
        callCount++
        if (callCount === 1) {
          // First call: search returns empty
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ items: [] }),
          } as Response)
        }
        // Second call: create returns new collection
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ guid: 'new-collection-guid' }),
        } as Response)
      })

      try {
        const collectionId = await provider.getOrCreateCollection('tenant-456')
        expect(collectionId).toBe('new-collection-guid')
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })

  describe('static createLibrary', () => {
    it('should create library and return credentials', async () => {
      const originalFetch = globalThis.fetch
      let callCount = 0
      globalThis.fetch = mockFetch(() => {
        callCount++
        if (callCount === 1) {
          // Create library
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                Id: 99999,
                ApiKey: 'new-library-api-key',
                PullZoneId: 12345,
              }),
          } as Response)
        }
        if (callCount === 2) {
          // Get pull zone details
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ Name: 'vz-new-library' }),
          } as Response)
        }
        // Configure pull zone
        return Promise.resolve({ ok: true } as Response)
      })

      try {
        const result = await BunnyStreamProvider.createLibrary(
          'account-api-key',
          'My Library'
        )

        expect(result.success).toBe(true)
        expect(result.libraryId).toBe('99999')
        expect(result.apiKey).toBe('new-library-api-key')
        expect(result.pullZoneId).toBe(12345)
        expect(result.pullZone).toBe('vz-new-library.b-cdn.net')
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should return error on creation failure', async () => {
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: false,
          status: 403,
          text: () => Promise.resolve('Forbidden'),
        } as Response)
      )

      try {
        const result = await BunnyStreamProvider.createLibrary(
          'invalid-key',
          'My Library'
        )

        expect(result.success).toBe(false)
        expect(result.error).toContain('403')
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should return the read-only key, which webhook signatures are verified with', async () => {
      const originalFetch = globalThis.fetch
      let callCount = 0
      globalThis.fetch = mockFetch(() => {
        callCount++
        if (callCount === 1) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                Id: 99999,
                ApiKey: 'write-key',
                ReadOnlyApiKey: 'read-only-key',
                PullZoneId: 12345,
              }),
          } as Response)
        }
        if (callCount === 2) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ Name: 'vz-new-library' }),
          } as Response)
        }
        return Promise.resolve({ ok: true } as Response)
      })

      try {
        const result = await BunnyStreamProvider.createLibrary('account-api-key', 'My Library')
        expect(result.readOnlyApiKey).toBe('read-only-key')
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should register the webhook URL on the new library when one is given', async () => {
      const originalFetch = globalThis.fetch
      const calls: { url: string; body?: unknown }[] = []
      globalThis.fetch = mockFetch(((url: string, init?: RequestInit) => {
        calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined })
        if (calls.length === 1) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ Id: 99999, ApiKey: 'k', PullZoneId: 12345 }),
          } as Response)
        }
        if (calls.length === 2) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ Name: 'vz-new-library' }),
          } as Response)
        }
        return Promise.resolve({ ok: true } as Response)
      }) as unknown as () => Promise<unknown>)

      try {
        await BunnyStreamProvider.createLibrary(
          'account-api-key',
          'My Library',
          'https://api.example.com/video/webhook/bunny'
        )

        const webhookCall = calls.find(
          (call) =>
            call.url === 'https://api.bunny.net/videolibrary/99999' &&
            (call.body as { WebhookUrl?: string } | undefined)?.WebhookUrl
        )
        expect(webhookCall).toBeDefined()
        expect((webhookCall!.body as { WebhookUrl: string }).WebhookUrl).toBe(
          'https://api.example.com/video/webhook/bunny'
        )
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should still succeed when the webhook call fails', async () => {
      // A library without a webhook is degraded, not broken — videos upload and
      // play, they just do not report encoding progress. Failing provisioning
      // over it would be worse.
      const originalFetch = globalThis.fetch
      let callCount = 0
      globalThis.fetch = mockFetch(() => {
        callCount++
        if (callCount === 1) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ Id: 99999, ApiKey: 'k', PullZoneId: 12345 }),
          } as Response)
        }
        if (callCount === 2) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ Name: 'vz-new-library' }),
          } as Response)
        }
        if (callCount === 3) {
          return Promise.resolve({ ok: true } as Response) // configurePullZone
        }
        return Promise.resolve({
          ok: false,
          status: 500,
          text: () => Promise.resolve('nope'),
        } as Response)
      })

      try {
        const result = await BunnyStreamProvider.createLibrary(
          'account-api-key',
          'My Library',
          'https://api.example.com/video/webhook/bunny'
        )
        expect(result.success).toBe(true)
        expect(result.libraryId).toBe('99999')
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })

  describe('static setWebhookUrl', () => {
    it('should report failure instead of throwing', async () => {
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: false,
          status: 401,
          text: () => Promise.resolve('Unauthorized'),
        } as Response)
      )

      try {
        const ok = await BunnyStreamProvider.setWebhookUrl('bad-key', 123, 'https://example.com/hook')
        expect(ok).toBe(false)
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })

  describe('static getLibraryKeys', () => {
    it('should return both keys so an existing library can be backfilled', async () => {
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ApiKey: 'write-key', ReadOnlyApiKey: 'read-only-key' }),
        } as Response)
      )

      try {
        const keys = await BunnyStreamProvider.getLibraryKeys('account-api-key', 657025)
        expect(keys?.apiKey).toBe('write-key')
        expect(keys?.readOnlyApiKey).toBe('read-only-key')
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('should return null when the library is not reachable', async () => {
      const originalFetch = globalThis.fetch
      globalThis.fetch = mockFetch(() => Promise.resolve({ ok: false, status: 404 } as Response))

      try {
        expect(await BunnyStreamProvider.getLibraryKeys('account-api-key', 1)).toBeNull()
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })
})
