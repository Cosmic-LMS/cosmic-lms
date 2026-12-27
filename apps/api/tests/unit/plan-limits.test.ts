import { describe, it, expect, afterEach } from 'bun:test'
import { Hono } from 'hono'
import {
  checkStorageUpload,
  hasPlanLimits,
  planLimitResponse,
  registerPlanLimits,
  PLAN_LIMIT_ERROR_CODE,
} from '../../src/lib/plan-limits'

const input = { tenantId: 't1', bytes: 10, via: 'direct' as const }

describe('plan-limits hook', () => {
  afterEach(() => registerPlanLimits(null))

  it('allows everything when no enforcer is registered (Community Edition)', async () => {
    expect(hasPlanLimits()).toBe(false)
    expect(await checkStorageUpload(input)).toEqual({ allowed: true })
  })

  it('returns the registered enforcer decision', async () => {
    const seen: any[] = []
    registerPlanLimits({
      checkStorageUpload: async (i) => {
        seen.push(i)
        return { allowed: false, limit: 'storage', message: 'full' }
      },
    })
    expect(hasPlanLimits()).toBe(true)
    expect(await checkStorageUpload(input)).toEqual({ allowed: false, limit: 'storage', message: 'full' })
    expect(seen).toEqual([input])
  })

  it('fails open when the enforcer throws', async () => {
    const originalError = console.error
    console.error = () => {}
    registerPlanLimits({ checkStorageUpload: async () => { throw new Error('db down') } })
    try {
      expect(await checkStorageUpload(input)).toEqual({ allowed: true })
    } finally {
      console.error = originalError
    }
  })

  it('renders 402 with PLAN_LIMIT_REACHED for a quota and 403 for presigned uploads', async () => {
    const app = new Hono()
    app.get('/quota', (c) =>
      planLimitResponse(c, { allowed: false, limit: 'storage', message: 'full', tier: 'free', usedBytes: 5, limitBytes: 4 })
    )
    app.get('/presigned', (c) => planLimitResponse(c, { allowed: false, limit: 'presigned_upload', message: 'no' }))

    const quota = await app.request('/quota')
    expect(quota.status).toBe(402)
    expect(await quota.json()).toEqual({
      error: 'full',
      code: PLAN_LIMIT_ERROR_CODE,
      limit: 'storage',
      tier: 'free',
      usedBytes: 5,
      limitBytes: 4,
    })

    const presigned = await app.request('/presigned')
    expect(presigned.status).toBe(403)
    expect(((await presigned.json()) as any).code).toBe(PLAN_LIMIT_ERROR_CODE)
  })
})
