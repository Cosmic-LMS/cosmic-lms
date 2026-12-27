import { describe, it, expect, mock, beforeEach, beforeAll } from 'bun:test'
import { generateToken } from '../../src/lib/auth'

// C5 regression: PUT /editor/lessons/:lessonId/content-blocks must never touch
// blocks that belong to another lesson (and therefore possibly another tenant).

const TENANT_A = '00000000-0000-0000-0000-00000000000a'
const TENANT_B = '00000000-0000-0000-0000-00000000000b'
const OWN_BLOCK = '11111111-1111-1111-1111-111111111111'
const VICTIM_BLOCK = '22222222-2222-2222-2222-222222222222'

type Block = { id: string; lessonId: number; type: string; content: any; position: number; isActive: boolean; sharing: any; mediaUrl: string | null }

let blocks: Block[] = []
let currentTenant = TENANT_A
const lessons: Record<number, { id: number; section: { courseId: number; course: { tenantId: string } } }> = {
  1: { id: 1, section: { courseId: 1, course: { tenantId: TENANT_A } } },
  2: { id: 2, section: { courseId: 2, course: { tenantId: TENANT_B } } },
}

function matches(b: Block, where: any): boolean {
  if (!where) return true
  if (where.lessonId !== undefined && b.lessonId !== where.lessonId) return false
  if (typeof where.id === 'string' && b.id !== where.id) return false
  if (where.id?.in && !where.id.in.includes(b.id)) return false
  if (where.id?.notIn && where.id.notIn.includes(b.id)) return false
  return true
}

const contentBlock = {
  findMany: async ({ where }: any) => blocks.filter((b) => matches(b, where)),
  deleteMany: async ({ where }: any) => {
    const before = blocks.length
    blocks = blocks.filter((b) => !matches(b, where))
    return { count: before - blocks.length }
  },
  update: async ({ where, data }: any) => {
    const b = blocks.find((x) => matches(x, where))
    if (!b) throw new Error('Record to update not found')
    Object.assign(b, data)
    return b
  },
  create: async ({ data }: any) => {
    const b = { id: crypto.randomUUID(), sharing: null, mediaUrl: null, ...data }
    blocks.push(b)
    return b
  },
}

const fakePrisma: any = {
  // authMiddleware reads roles/tenant from the DB; the teacher belongs to whichever
  // tenant the test token names (tracked in currentTenant)
  staff: { findUnique: async () => ({ isActive: true, roles: ['teacher'], tenantId: currentTenant, passwordChangedAt: null }) },
  lesson: { findUnique: async ({ where }: any) => lessons[where.id] ?? null },
  contentBlock,
  $transaction: async (fn: any) => fn(fakePrisma),
}

mock.module('../../src/lib/prisma', () => ({ prisma: fakePrisma }))

let editor: any
beforeAll(async () => {
  editor = (await import('../../src/routes/editor.js')).default
})

function teacherOf(tenantId: string) {
  return generateToken('33333333-3333-3333-3333-333333333333', 't@example.com', ['teacher'], tenantId, 'a', 'staff')
}

async function put(lessonId: number, body: unknown, tenantId = TENANT_A) {
  currentTenant = tenantId
  return editor.request(`/lessons/${lessonId}/content-blocks`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacherOf(tenantId)}` },
    body: JSON.stringify(body),
  })
}

describe('PUT /editor/lessons/:lessonId/content-blocks tenant isolation (C5)', () => {
  beforeEach(() => {
    blocks = [
      { id: OWN_BLOCK, lessonId: 1, type: 'text', content: { text: 'mine' }, position: 0, isActive: true, sharing: null, mediaUrl: null },
      { id: VICTIM_BLOCK, lessonId: 2, type: 'text', content: { text: 'victim' }, position: 0, isActive: true, sharing: null, mediaUrl: null },
    ]
  })

  it('rejects a block id that belongs to another tenant lesson and leaves it untouched', async () => {
    const res = await put(1, {
      blocks: [
        { id: OWN_BLOCK, type: 'text', content: { text: 'mine' }, position: 0 },
        { id: VICTIM_BLOCK, type: 'text', content: { text: 'pwned' }, position: 1, isActive: false },
      ],
    })

    expect(res.status).toBe(400)
    const victim = blocks.find((b) => b.id === VICTIM_BLOCK)!
    expect(victim.content).toEqual({ text: 'victim' })
    expect(victim.isActive).toBe(true)
    // Own lesson must not have been modified either (request rejected before the transaction)
    expect(blocks.find((b) => b.id === OWN_BLOCK)).toBeDefined()
  })

  it('still updates own blocks and creates temp blocks', async () => {
    const res = await put(1, {
      blocks: [
        { id: OWN_BLOCK, type: 'text', content: { text: 'edited' }, position: 0 },
        { id: 'temp-1', type: 'text', content: { text: 'new' }, position: 1 },
      ],
    })

    expect(res.status).toBe(200)
    const json = (await res.json()) as any
    expect(json.contentBlocks).toHaveLength(2)
    expect(blocks.find((b) => b.id === OWN_BLOCK)!.content).toEqual({ text: 'edited' })
    expect(blocks.find((b) => b.id === VICTIM_BLOCK)!.content).toEqual({ text: 'victim' })
  })

  it('returns 404 for a lesson of another tenant', async () => {
    const res = await put(2, { blocks: [] })
    expect(res.status).toBe(404)
    expect(blocks).toHaveLength(2)
  })
})
