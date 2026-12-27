import { Hono } from 'hono'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { authMiddleware, requireEditorAccess } from '../middleware/auth'
import { UserContext } from '../types/hono'

type AuthContext = { Variables: { user: UserContext } }

const sharedBlocks = new Hono<AuthContext>()

sharedBlocks.use('/*', authMiddleware)
sharedBlocks.use('/*', requireEditorAccess)

function handleError(c: any, error: unknown) {
  console.error('[shared-blocks]', error)
  const message = error instanceof Error ? error.message : 'Internal server error'
  return c.json({ error: message }, message.includes('not found') ? 404 : 500)
}

// GET /editor/shared-blocks — list shared (source) blocks for the tenant
sharedBlocks.get('/', async (c) => {
  try {
    const user = c.get('user')
    const typeFilter = c.req.query('type')

    const where: any = {
      lesson: { section: { course: { tenantId: user.tenantId } } },
      NOT: { sharing: { equals: Prisma.DbNull } },
    }

    if (typeFilter) {
      where.type = typeFilter
    }

    const blocks = await prisma.contentBlock.findMany({
      where,
      include: {
        lesson: {
          select: {
            title: true,
            section: { select: { course: { select: { title: true } } } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    // Only keep actual source blocks (have a name, not a sourceId)
    const sourceBlocks = blocks.filter(
      (b: any) => b.sharing && (b.sharing as any).name && !(b.sharing as any).sourceId
    )

    // Count references for each source
    const sourceIds = sourceBlocks.map((b) => b.id)
    let refCounts: Record<string, number> = {}

    if (sourceIds.length > 0) {
      const rows = await prisma.$queryRaw<Array<{ source_id: string; count: number }>>`
        SELECT sharing->>'sourceId' as source_id, COUNT(*)::int as count
        FROM content_blocks
        WHERE sharing->>'sourceId' IS NOT NULL
          AND sharing->>'sourceId' = ANY(${sourceIds}::text[])
        GROUP BY sharing->>'sourceId'
      `
      refCounts = Object.fromEntries(rows.map((r) => [r.source_id, r.count]))
    }

    const result = sourceBlocks.map((b: any) => ({
      id: b.id,
      type: b.type,
      content: b.content,
      mediaUrl: b.mediaUrl,
      sharing: b.sharing,
      createdAt: b.createdAt,
      lessonTitle: b.lesson?.title ?? null,
      courseTitle: b.lesson?.section?.course?.title ?? null,
      refCount: refCounts[b.id] ?? 0,
    }))

    return c.json({ sharedBlocks: result })
  } catch (error) {
    return handleError(c, error)
  }
})

// POST /editor/shared-blocks/from-block/:blockId — mark existing block as shared
sharedBlocks.post('/from-block/:blockId', async (c) => {
  try {
    const user = c.get('user')
    const blockId = c.req.param('blockId')
    const body = await c.req.json()
    const { name } = body

    if (!name || typeof name !== 'string' || !name.trim()) {
      return c.json({ error: 'Name is required' }, 400)
    }

    // Verify ownership
    const block = await prisma.contentBlock.findUnique({
      where: { id: blockId },
      include: { lesson: { include: { section: { include: { course: true } } } } },
    })

    if (!block || block.lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Block not found' }, 404)
    }

    if (block.sharing) {
      return c.json({ error: 'Block already has sharing configuration' }, 400)
    }

    const updated = await prisma.contentBlock.update({
      where: { id: blockId },
      data: { sharing: { name: name.trim() } },
    })

    return c.json({ contentBlock: updated })
  } catch (error) {
    return handleError(c, error)
  }
})

// PATCH /editor/shared-blocks/:id — update shared block content or name
sharedBlocks.patch('/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = c.req.param('id')
    const body = await c.req.json()

    const block = await prisma.contentBlock.findUnique({
      where: { id },
      include: { lesson: { include: { section: { include: { course: true } } } } },
    })

    if (!block || block.lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Block not found' }, 404)
    }

    if (!block.sharing || !(block.sharing as any).name) {
      return c.json({ error: 'Block is not a shared source' }, 400)
    }

    const data: any = {}
    if (body.content !== undefined) data.content = body.content
    if (body.mediaUrl !== undefined) data.mediaUrl = body.mediaUrl
    if (body.type !== undefined) data.type = body.type
    if (body.name !== undefined) {
      data.sharing = { ...(block.sharing as any), name: body.name }
    }

    const updated = await prisma.contentBlock.update({
      where: { id },
      data,
    })

    return c.json({ contentBlock: updated })
  } catch (error) {
    return handleError(c, error)
  }
})

// POST /editor/shared-blocks/:id/unshare — remove from shared, snapshot into all refs
sharedBlocks.post('/:id/unshare', async (c) => {
  try {
    const user = c.get('user')
    const id = c.req.param('id')

    const source = await prisma.contentBlock.findUnique({
      where: { id },
      include: { lesson: { include: { section: { include: { course: true } } } } },
    })

    if (!source || source.lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Block not found' }, 404)
    }

    if (!source.sharing || !(source.sharing as any).name) {
      return c.json({ error: 'Block is not a shared source' }, 400)
    }

    await prisma.$transaction(async (tx) => {
      // Find all references
      const refs = await tx.contentBlock.findMany({
        where: { sharing: { path: ['sourceId'], equals: id } },
      })

      // Snapshot content into each reference
      for (const ref of refs) {
        await tx.contentBlock.update({
          where: { id: ref.id },
          data: {
            content: source.content ?? Prisma.JsonNull,
            type: source.type,
            mediaUrl: source.mediaUrl,
            sharing: Prisma.JsonNull,
          },
        })
      }

      // Remove sharing from source
      await tx.contentBlock.update({
        where: { id },
        data: { sharing: Prisma.JsonNull },
      })
    })

    return c.json({ success: true })
  } catch (error) {
    return handleError(c, error)
  }
})

// POST /editor/shared-blocks/:id/detach/:blockId — detach one reference
sharedBlocks.post('/:id/detach/:blockId', async (c) => {
  try {
    const user = c.get('user')
    const sourceId = c.req.param('id')
    const blockId = c.req.param('blockId')

    // Verify source ownership
    const source = await prisma.contentBlock.findUnique({
      where: { id: sourceId },
      include: { lesson: { include: { section: { include: { course: true } } } } },
    })

    if (!source || source.lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Source block not found' }, 404)
    }

    // Verify the reference block
    const ref = await prisma.contentBlock.findUnique({
      where: { id: blockId },
      include: { lesson: { include: { section: { include: { course: true } } } } },
    })

    if (!ref || ref.lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Reference block not found' }, 404)
    }

    if (!ref.sharing || (ref.sharing as any).sourceId !== sourceId) {
      return c.json({ error: 'Block is not a reference to this source' }, 400)
    }

    // Snapshot content from source into the reference
    await prisma.contentBlock.update({
      where: { id: blockId },
      data: {
        content: source.content ?? Prisma.JsonNull,
        type: source.type,
        mediaUrl: source.mediaUrl,
        sharing: Prisma.JsonNull,
      },
    })

    return c.json({ success: true })
  } catch (error) {
    return handleError(c, error)
  }
})

export default sharedBlocks
