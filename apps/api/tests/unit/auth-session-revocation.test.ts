import { describe, it, expect, mock, beforeAll } from 'bun:test'
import * as jwt from 'jsonwebtoken'
import { Hono } from 'hono'
import { isTokenRevoked } from '../../src/lib/account-status'

// H1 regressions: roles come from the DB, /auth/refresh never copies claims
// from the presented token, and a password change revokes older tokens.

const TENANT = '00000000-0000-0000-0000-00000000000a'
const SECRET = process.env.JWT_SECRET!

type StaffRow = { id: string; email: string; roles: string[]; tenantId: string; isActive: boolean; passwordChangedAt: Date | null }
const staffRows: Record<string, StaffRow> = {}

const fakePrisma: any = {
  staff: {
    findUnique: async ({ where }: any) => staffRows[where.id] ?? null,
  },
  student: { findUnique: async () => null },
  tenant: { findUnique: async () => ({ slug: 'school' }) },
}

mock.module('../../src/lib/prisma', () => ({ prisma: fakePrisma }))

let authMiddleware: any
let loginRoutes: any
beforeAll(async () => {
  authMiddleware = (await import('../../src/middleware/auth.js')).authMiddleware
  loginRoutes = (await import('../../src/routes/auth/login.js')).default
})

function sign(id: string, roles: string[], iatSeconds?: number) {
  const payload: any = { userId: id, email: `${id}@x.io`, roles, tenantId: TENANT, tenantSlug: 'school', userType: 'staff' }
  if (iatSeconds !== undefined) payload.iat = iatSeconds
  return jwt.sign(payload, SECRET, { expiresIn: '7d' })
}

function whoami() {
  const app = new Hono()
  app.get('/me', authMiddleware, (c: any) => c.json(c.get('user')))
  return app
}

describe('isTokenRevoked', () => {
  it('never revokes when the password was never changed', () => {
    expect(isTokenRevoked(1, null)).toBe(false)
  })
  it('revokes tokens issued before the change, keeps those from the same second on', () => {
    const changed = 1_700_000_000_500
    expect(isTokenRevoked(1_699_999_999, changed)).toBe(true)
    expect(isTokenRevoked(1_700_000_000, changed)).toBe(false)
    expect(isTokenRevoked(undefined, changed)).toBe(true)
  })
})

describe('authMiddleware (H1)', () => {
  it('uses roles from the DB, not from the token', async () => {
    const id = '10000000-0000-0000-0000-000000000001'
    staffRows[id] = { id, email: 'a@x.io', roles: ['teacher'], tenantId: TENANT, isActive: true, passwordChangedAt: null }
    const res = await whoami().request('/me', { headers: { Authorization: `Bearer ${sign(id, ['admin', 'teacher'])}` } })
    expect(res.status).toBe(200)
    expect(((await res.json()) as any).roles).toEqual(['teacher'])
  })

  it('rejects a token issued before the last password change', async () => {
    const id = '10000000-0000-0000-0000-000000000002'
    const now = Math.floor(Date.now() / 1000)
    staffRows[id] = { id, email: 'b@x.io', roles: ['teacher'], tenantId: TENANT, isActive: true, passwordChangedAt: new Date(Date.now()) }
    const old = await whoami().request('/me', { headers: { Authorization: `Bearer ${sign(id, ['teacher'], now - 3600)}` } })
    expect(old.status).toBe(401)
    expect(((await old.json()) as any).code).toBe('TOKEN_REVOKED')
  })

  it('accepts a token issued after the change', async () => {
    const id = '10000000-0000-0000-0000-000000000003'
    staffRows[id] = { id, email: 'c@x.io', roles: ['teacher'], tenantId: TENANT, isActive: true, passwordChangedAt: new Date(Date.now() - 3600_000) }
    const res = await whoami().request('/me', { headers: { Authorization: `Bearer ${sign(id, ['teacher'])}` } })
    expect(res.status).toBe(200)
  })

  it('rejects a token whose tenant no longer matches the account', async () => {
    const id = '10000000-0000-0000-0000-000000000004'
    staffRows[id] = { id, email: 'd@x.io', roles: ['admin'], tenantId: '00000000-0000-0000-0000-0000000000ff', isActive: true, passwordChangedAt: null }
    const res = await whoami().request('/me', { headers: { Authorization: `Bearer ${sign(id, ['admin'])}` } })
    expect(res.status).toBe(401)
  })
})

describe('POST /auth/refresh (H1)', () => {
  it('re-issues the token with the roles currently in the DB', async () => {
    const id = '10000000-0000-0000-0000-000000000005'
    staffRows[id] = { id, email: 'e@x.io', roles: ['teacher'], tenantId: TENANT, isActive: true, passwordChangedAt: null }
    const res = await loginRoutes.request('/refresh', {
      method: 'POST',
      headers: { Authorization: `Bearer ${sign(id, ['admin', 'teacher'])}` },
    })
    expect(res.status).toBe(200)
    const { token } = (await res.json()) as any
    const decoded = jwt.verify(token, SECRET) as any
    expect(decoded.roles).toEqual(['teacher'])
    expect(decoded.tenantId).toBe(TENANT)
  })
})
