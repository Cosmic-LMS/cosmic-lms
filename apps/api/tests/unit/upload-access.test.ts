import { describe, it, expect, mock, beforeAll, beforeEach, afterAll } from 'bun:test'
import { generateToken } from '../../src/lib/auth'
import { registerPlanLimits } from '../../src/lib/plan-limits'
import path from 'node:path'
import { paths } from '../../src/lib/paths'

// H4 regressions: students must not replace course content media, and an SVG
// that fails conversion must never be stored as image/svg+xml.

const TENANT = '00000000-0000-0000-0000-00000000000a'
const STUDENT = '44444444-4444-4444-4444-444444444444'
const TEACHER = '55555555-5555-5555-5555-555555555555'

let uploads: any[] = []
let deleted: string[] = []

const fakePrisma: any = {
  staff: { findUnique: async () => ({ isActive: true, roles: ['teacher'], tenantId: TENANT, passwordChangedAt: null }) },
  student: { findUnique: async () => ({ status: 'active', tenantId: TENANT, passwordChangedAt: null }) },
  course: {
    findFirst: async ({ where }: any) => (where.tenantId === TENANT ? { id: where.id, tenantId: TENANT } : null),
    findUnique: async () => ({ id: 1, logoUrl: null }),
    update: async () => ({}),
  },
  storageFile: {
    findUnique: async ({ where }: any) => ({ id: where.id, tenantId: TENANT, uploadedBy: TEACHER }),
  },
}

const fakeStorage = {
  uploadFile: async (buf: Buffer, opts: any) => {
    uploads.push({ buf, opts })
    return { success: true, file: { id: 'f1', key: 'x.png', url: 'https://cdn.example.com/x.png', fileName: 'x.png', mimeType: 'image/png', size: buf.length } }
  },
  deleteFile: async (id: string) => {
    deleted.push(id)
    return { success: true }
  },
  deleteFileByKey: async () => ({ success: true }),
}

mock.module('../../src/lib/prisma', () => ({ prisma: fakePrisma }))
mock.module('../../src/lib/storage/storage-service', () => ({
  getStorageService: () => fakeStorage,
  StorageService: class {},
}))
// In the cloud edition (CI builds core with cloud/ present) the route resolves
// cloud storage instead — same fake, so no test talks to a real bucket.
mock.module(path.join(paths.CLOUD_STORAGE, 'index.ts'), () => ({
  getCloudStorageService: () => fakeStorage,
}))

let upload: any
beforeAll(async () => {
  upload = (await import('../../src/routes/upload.js')).default
})

function tokenFor(id: string, roles: string[], type: 'staff' | 'student') {
  return generateToken(id, `${id}@example.com`, roles, TENANT, 'a', type)
}

function form(file: File, entityType: string, entityId: string, field: string) {
  const fd = new FormData()
  fd.append('file', file)
  fd.append('entityType', entityType)
  fd.append('entityId', entityId)
  fd.append('field', field)
  return fd
}

const png = () => new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/png' })
// Malformed on purpose so the real sharp conversion fails and returns null
const svg = () => new File(['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><g'], 'x.svg', { type: 'image/svg+xml' })

describe('upload access (H4)', () => {
  beforeEach(() => {
    uploads = []
    deleted = []
  })

  it('forbids a student from replacing a course logo', async () => {
    const res = await upload.request('/', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenFor(STUDENT, ['student'], 'student')}` },
      body: form(png(), 'course', '1', 'logoUrl'),
    })
    expect(res.status).toBe(403)
    expect(uploads).toHaveLength(0)
  })

  it('forbids a student from getting a presigned URL for lesson content', async () => {
    const res = await upload.request('/presigned', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenFor(STUDENT, ['student'], 'student')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'a.png', mimeType: 'image/png', entityType: 'content_block', entityId: 'x', field: 'mediaUrl' }),
    })
    expect(res.status).toBe(403)
  })

  it('lets a teacher upload a course logo', async () => {
    const res = await upload.request('/', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenFor(TEACHER, ['teacher'], 'staff')}` },
      body: form(png(), 'course', '1', 'logoUrl'),
    })
    expect(res.status).toBe(201)
    expect(uploads).toHaveLength(1)
  })

  it('rejects an SVG that could not be converted instead of storing it raw', async () => {
    const res = await upload.request('/', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenFor(TEACHER, ['teacher'], 'staff')}` },
      body: form(svg(), 'course', '1', 'logoUrl'),
    })
    expect(res.status).toBe(400)
    expect(((await res.json()) as any).error).toContain('SVG')
    expect(uploads).toHaveLength(0)
  })

  it('forbids a student from deleting a file someone else uploaded', async () => {
    const res = await upload.request('/f1', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenFor(STUDENT, ['student'], 'student')}` },
    })
    expect(res.status).toBe(403)
    expect(deleted).toHaveLength(0)
  })
})

describe('plan limits on upload routes', () => {
  const checks: any[] = []

  beforeEach(() => {
    uploads = []
    checks.length = 0
    registerPlanLimits({
      checkStorageUpload: async (input) => {
        checks.push(input)
        return input.bytes > 3 || input.via === 'presigned'
          ? { allowed: false, limit: input.via === 'presigned' ? 'presigned_upload' : 'storage', message: 'Storage limit reached', tier: 'free' }
          : { allowed: true }
      },
    })
  })
  afterAll(() => registerPlanLimits(null))

  const teacher = () => ({ Authorization: `Bearer ${tokenFor(TEACHER, ['teacher'], 'staff')}` })

  it('refuses an upload over the storage quota with 402 PLAN_LIMIT_REACHED and stores nothing', async () => {
    const big = new File([new Uint8Array([137, 80, 78, 71, 13, 10])], 'big.png', { type: 'image/png' })
    const res = await upload.request('/', { method: 'POST', headers: teacher(), body: form(big, 'course', '1', 'logoUrl') })
    expect(res.status).toBe(402)
    const body = (await res.json()) as any
    expect(body.code).toBe('PLAN_LIMIT_REACHED')
    expect(body.limit).toBe('storage')
    expect(uploads).toHaveLength(0)
    expect(checks).toEqual([{ tenantId: TENANT, bytes: 6, via: 'direct' }])
  })

  it('lets an upload within the quota through', async () => {
    const small = new File([new Uint8Array([1, 2, 3])], 'ok.png', { type: 'image/png' })
    const res = await upload.request('/', { method: 'POST', headers: teacher(), body: form(small, 'course', '1', 'logoUrl') })
    expect(res.status).toBe(201)
    expect(uploads).toHaveLength(1)
  })

  it('checks the access rules before the quota (no usage lookup for a forbidden upload)', async () => {
    const res = await upload.request('/', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenFor(STUDENT, ['student'], 'student')}` },
      body: form(png(), 'course', '1', 'logoUrl'),
    })
    expect(res.status).toBe(403)
    expect(checks).toHaveLength(0)
  })

  it('asks the enforcer before issuing a presigned URL and passes the declared size', async () => {
    const res = await upload.request('/presigned', {
      method: 'POST',
      headers: { ...teacher(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'a.png', mimeType: 'image/png', entityType: 'course', entityId: '1', field: 'logoUrl', size: 2048 }),
    })
    expect(res.status).toBe(403)
    expect(((await res.json()) as any).limit).toBe('presigned_upload')
    expect(checks).toEqual([{ tenantId: TENANT, bytes: 2048, via: 'presigned' }])
  })
})
