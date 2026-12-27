import { describe, it, expect, afterEach } from 'bun:test'
import health from '../../src/routes/health'

// Only the liveness route is covered here: it is the one platforms poll, and it
// is pure. /health/ready talks to a real database, so it is verified against a
// running container instead of being mocked into meaninglessness.
describe('GET /health', () => {
  const originalBuildId = process.env.BUILD_ID

  afterEach(() => {
    if (originalBuildId === undefined) {
      delete process.env.BUILD_ID
    } else {
      process.env.BUILD_ID = originalBuildId
    }
  })

  it('responds 200 without auth or a database', async () => {
    const res = await health.request('/')
    expect(res.status).toBe(200)

    const body = await res.json()
    expect(body.status).toBe('ok')
    expect(['community', 'cloud']).toContain(body.edition)
    expect(typeof body.version).toBe('string')
  })

  it('reports the build it came from', async () => {
    process.env.BUILD_ID = 'abc123def456'

    const res = await health.request('/')
    const body = await res.json()

    expect(body.buildId).toBe('abc123def456')
  })

  it('falls back to "unknown" when the build is unstamped', async () => {
    delete process.env.BUILD_ID

    const res = await health.request('/')
    const body = await res.json()

    // Community images carry no build stamp — that must not break the probe
    expect(body.buildId).toBe('unknown')
  })
})
