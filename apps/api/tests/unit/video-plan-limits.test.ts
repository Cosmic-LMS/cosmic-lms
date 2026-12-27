import { describe, it, expect, mock, beforeAll, beforeEach, afterAll } from 'bun:test'
import { generateToken } from '../../src/lib/auth'
import { registerPlanLimits } from '../../src/lib/plan-limits'

// POST /video/create must ask the plan-limit hook before creating a video
// (the video's size is unknown, so bytes=0).

const TENANT = '00000000-0000-0000-0000-00000000000b'
const ADMIN = '66666666-6666-6666-6666-666666666666'

let created: string[] = []

mock.module('../../src/lib/prisma', () => ({
  prisma: {
    staff: { findUnique: async () => ({ isActive: true, roles: ['admin'], tenantId: TENANT, passwordChangedAt: null }) },
    student: { findUnique: async () => null },
  },
}))
mock.module('../../src/lib/video', () => {
  const service = {
    createVideoUpload: async (title: string) => {
      created.push(title)
      return { success: true, videoId: 'v1', tusEndpoint: 'https://tus.example.com' }
    },
    getTusUploadHeaders: async () => ({}),
  }
  return { getVideoService: () => service, getActiveVideoService: async () => service }
})

let video: any
beforeAll(async () => {
  video = (await import('../../src/routes/video.js')).default
})
afterAll(() => registerPlanLimits(null))

const create = () =>
  video.request('/create', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${generateToken(ADMIN, 'a@example.com', ['admin'], TENANT, 'a', 'staff')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: 'Intro' }),
  })

describe('plan limits on POST /video/create', () => {
  beforeEach(() => {
    created = []
  })

  it('refuses with 402 PLAN_LIMIT_REACHED when the tenant is at its storage limit', async () => {
    const checks: any[] = []
    registerPlanLimits({
      checkStorageUpload: async (input) => {
        checks.push(input)
        return { allowed: false, limit: 'storage', message: 'Storage limit reached' }
      },
    })
    const res = await create()
    expect(res.status).toBe(402)
    expect(((await res.json()) as any).code).toBe('PLAN_LIMIT_REACHED')
    expect(created).toHaveLength(0)
    expect(checks).toEqual([{ tenantId: TENANT, bytes: 0, via: 'video' }])
  })

  it('creates the video when the plan allows it', async () => {
    registerPlanLimits({ checkStorageUpload: async () => ({ allowed: true }) })
    const res = await create()
    expect(res.status).toBe(200)
    expect(created).toEqual(['Intro'])
  })
})
