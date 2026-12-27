import { describe, it, expect, mock, beforeEach, afterEach } from 'bun:test'
import path from 'node:path'
import { paths } from '../../../src/lib/paths'
import { registerPlanLimits } from '../../../src/lib/plan-limits'

// Uploaded files must go away together with the course content they belong to,
// but never while something still shows them.

const TENANT = '00000000-0000-0000-0000-0000000000f1'

type Row = { id: string; tenantId: string; key: string; entityType: string; entityId: string }
let files: Row[] = []
let referencedKeys: string[] = []
let referenceCheckFails = false
let deleted: string[] = []
let created: any[] = []
let uploadId = 'row-from-community'

const fakePrisma: any = {
  course: { findMany: async () => [{ id: 7 }, { id: 8 }] },
  lesson: { findMany: async () => [{ id: 70 }, { id: 71 }] },
  contentBlock: { findMany: async () => [{ id: 'block-1' }] },
  storageFile: {
    findMany: async ({ where }: any) =>
      files
        .filter(
          (f) =>
            f.tenantId === where.tenantId &&
            where.OR.some((o: any) => o.entityType === f.entityType && o.entityId.in.includes(f.entityId))
        )
        .map(({ id, key }) => ({ id, key })),
    create: async ({ data }: any) => {
      created.push(data)
      return { id: 'row-1', ...data }
    },
  },
  $queryRaw: async (_sql: unknown, keys: string[]) => {
    if (referenceCheckFails) throw new Error('db down')
    return keys.filter((k) => referencedKeys.includes(k)).map((key) => ({ key }))
  },
}

const fakeStorage = {
  initProvider: async () => ({}),
  uploadFile: async (buf: Buffer, opts: any) => ({
    success: true,
    file: { id: uploadId, key: `tenants/${TENANT}/x.png`, url: 'https://cdn.example.com/x.png', fileName: opts.fileName, mimeType: opts.mimeType, size: buf.length },
  }),
  deleteFile: async (id: string) => {
    deleted.push(id)
    return { success: true }
  },
}

mock.module('../../../src/lib/prisma', () => ({ prisma: fakePrisma }))
mock.module('../../../src/lib/storage/storage-service', () => ({
  getStorageService: () => fakeStorage,
  StorageService: class {},
}))
mock.module(path.join(paths.CLOUD_STORAGE, 'index.ts'), () => ({ getCloudStorageService: () => fakeStorage }))

const { collectContentFiles, deleteUnreferencedFiles } = await import('../../../src/lib/storage/entity-files')
const { storeTenantFile } = await import('../../../src/lib/storage/active-storage')

const file = (id: string, entityType: string, entityId: string, tenantId = TENANT): Row => ({
  id,
  tenantId,
  key: `tenants/${tenantId}/${entityType}/${entityId}/${id}.png`,
  entityType,
  entityId,
})

const originalWarn = console.warn
beforeEach(() => {
  console.warn = () => {}
  files = [
    file('logo', 'course', '7'),
    file('subtitles', 'lesson', '70'),
    file('image', 'content_block', 'block-1'),
    file('other-course', 'course', '99'),
    file('avatar', 'user', '7'),
    file('foreign', 'course', '7', '00000000-0000-0000-0000-0000000000f2'),
  ]
  referencedKeys = []
  referenceCheckFails = false
  deleted = []
  created = []
  uploadId = 'row-from-community'
})
afterEach(() => {
  console.warn = originalWarn
  registerPlanLimits(null)
})

const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort()

describe('collectContentFiles', () => {
  it('finds files of a course, its lessons and their blocks, and nothing else', async () => {
    expect(ids(await collectContentFiles(TENANT, { courseId: 7 }))).toEqual(['image', 'logo', 'subtitles'])
  })

  it('limits a lesson to its own files', async () => {
    expect(ids(await collectContentFiles(TENANT, { lessonId: 70 }))).toEqual(['image', 'subtitles'])
  })

  it('looks up blocks by id', async () => {
    expect(ids(await collectContentFiles(TENANT, { blockIds: ['block-1'] }))).toEqual(['image'])
    expect(await collectContentFiles(TENANT, { blockIds: [] })).toEqual([])
  })
})

describe('deleteUnreferencedFiles', () => {
  it('deletes files nothing points at', async () => {
    const found = await collectContentFiles(TENANT, { courseId: 7 })
    expect(await deleteUnreferencedFiles(TENANT, found)).toBe(3)
    expect([...deleted].sort()).toEqual(['image', 'logo', 'subtitles'])
  })

  it('keeps a file another block still shows', async () => {
    const found = await collectContentFiles(TENANT, { blockIds: ['block-1'] })
    referencedKeys = [found[0]!.key]
    expect(await deleteUnreferencedFiles(TENANT, found)).toBe(0)
    expect(deleted).toEqual([])
  })

  it('deletes nothing when references cannot be checked', async () => {
    const found = await collectContentFiles(TENANT, { courseId: 7 })
    referenceCheckFails = true
    expect(await deleteUnreferencedFiles(TENANT, found)).toBe(0)
    expect(deleted).toEqual([])
  })
})

describe('storeTenantFile', () => {
  const opts = { fileName: 'a.png', mimeType: 'image/png', entityType: 'support_message', entityId: 'c1', field: 'media' }

  it('writes the storage_files row the cloud service leaves to its caller', async () => {
    uploadId = 'cloud_123'
    const result = await storeTenantFile(TENANT, Buffer.from('abc'), opts)
    expect(result).toMatchObject({ success: true, file: { id: 'row-1', url: 'https://cdn.example.com/x.png' } })
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({ tenantId: TENANT, entityType: 'support_message', size: 3n })
  })

  it('does not write a second row for the community service', async () => {
    const result = await storeTenantFile(TENANT, Buffer.from('abc'), opts)
    expect(result.success).toBe(true)
    expect(created).toHaveLength(0)
  })

  it('refuses when the plan is full', async () => {
    registerPlanLimits({ checkStorageUpload: async () => ({ allowed: false, limit: 'storage', message: 'full' }) })
    const result = await storeTenantFile(TENANT, Buffer.from('abc'), opts)
    expect(result).toMatchObject({ success: false, planLimit: { limit: 'storage' } })
    expect(created).toHaveLength(0)
  })
})
