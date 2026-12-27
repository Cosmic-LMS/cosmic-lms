import { Hono } from 'hono'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { authMiddleware, requireEditorAccess } from '../middleware/auth'
import { UserContext } from '../types/hono'
import { generateSlug } from '../lib/transliterate'
import { getActiveVideoService } from '../lib/video'
import { collectContentFiles, deleteUnreferencedFiles, lessonsWithin, type ContentScope } from '../lib/storage/entity-files'
import type { VideoMeta, VideoSource } from '../lib/video/providers/types'

type AuthContext = { Variables: { user: UserContext } }

const editor = new Hono<AuthContext>()

// Apply auth middleware to all routes
editor.use('/*', authMiddleware)

editor.use('/*', requireEditorAccess)

function parseId(param: string | undefined) {
  if (!param) {
    throw new Error('ID parameter is required')
  }

  const id = Number(param)
  if (Number.isNaN(id) || id <= 0) {
    throw new Error('ID parameter must be a positive number')
  }

  return id
}

function handleError(c: any, error: unknown) {
  console.error('[editor]', error)
  const message = error instanceof Error ? error.message : 'Internal server error'
  return c.json({ error: message }, message.includes('not found') ? 404 : 500)
}

function isValidHttpUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function sanitizeMetadata(metadata: unknown): Record<string, unknown> | undefined {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return undefined
  const result = { ...(metadata as Record<string, unknown>) }
  if ('landingUrl' in result) {
    if (result.landingUrl && !isValidHttpUrl(result.landingUrl)) {
      delete result.landingUrl
    }
  }
  return result
}

/** Delete the assets behind removed video sources (Bunny videos, uploaded files). */
async function cleanupRemovedSources(tenantId: string, sources: VideoSource[]) {
  // Only act on sources we actually own — for s3 we need a storageFileId
  // (uploaded via our storage service), and for bunny a bunnyVideoId.
  // External URLs and pasted s3 mirrors that we never uploaded are left alone.
  const bunnyIds = sources.filter(s => s.kind === 'bunny' && s.bunnyVideoId).map(s => s.bunnyVideoId!)
  const storageIds = sources.filter(s => s.kind === 's3' && s.storageFileId).map(s => s.storageFileId!)

  if (bunnyIds.length > 0) {
    try {
      const videoService = await getActiveVideoService(tenantId)
      await Promise.allSettled(
        bunnyIds.map(id => videoService.deleteVideo(id).catch(err => {
          console.warn(`[editor] Bunny delete failed for ${id}:`, err)
        }))
      )
    } catch (err) {
      console.warn('[editor] Bunny cleanup failed:', err)
    }
  }

  if (storageIds.length > 0) {
    // Through the active storage service: the community one also reaches the
    // cloud bucket (env fallback) but does not decrement the usage counter.
    try {
      const files = await prisma.storageFile.findMany({
        where: { tenantId, id: { in: storageIds } },
        select: { id: true, key: true },
      })
      await deleteUnreferencedFiles(tenantId, files)
    } catch (err) {
      console.warn('[editor] S3 cleanup failed:', err)
    }
  }
}

/**
 * Prepare removal of everything uploaded for content that is about to be
 * deleted. Returns the cleanup to run once the delete went through.
 */
async function prepareContentCleanup(tenantId: string, scope: ContentScope): Promise<() => Promise<void>> {
  const files = await collectContentFiles(tenantId, scope)
  let sources: VideoSource[] = []
  try {
    const where = lessonsWithin(scope)
    const lessons = where ? await prisma.lesson.findMany({ where, select: { videoMeta: true } }) : []
    sources = lessons.flatMap((l) => {
      const meta = (l.videoMeta ?? {}) as VideoMeta
      return Array.isArray(meta.sources) ? meta.sources : []
    })
  } catch (err) {
    console.warn('[editor] Could not list video sources of deleted content:', err)
  }

  return async () => {
    // Sequential on purpose: a video can be both a source and a lesson file.
    await cleanupRemovedSources(tenantId, sources)
    const handled = new Set(sources.map((s) => s.storageFileId).filter(Boolean))
    await deleteUnreferencedFiles(tenantId, files.filter((f) => !handled.has(f.id)))
  }
}

/**
 * Rebuilds the entire "next" relationship chain for a course in a single transaction.
 * Deletes all existing "next" relationships between lessons in the course,
 * then creates within-section chains and cross-section links.
 */
async function rebuildCourseNextChain(courseId: number) {
  const sections = await prisma.section.findMany({
    where: { courseId },
    orderBy: { position: 'asc' },
    include: {
      lessons: {
        orderBy: { position: 'asc' },
        select: { id: true },
      },
    },
  })

  const allLessonIds = sections.flatMap(s => s.lessons.map(l => l.id))
  if (allLessonIds.length === 0) return

  // Build all "next" pairs: within-section + cross-section
  const pairs: { sourceLessonId: number; targetLessonId: number; relationshipType: string }[] = []

  const nonEmptySections = sections.filter(s => s.lessons.length > 0)

  for (const section of nonEmptySections) {
    // Within-section chain
    for (let i = 0; i < section.lessons.length - 1; i++) {
      pairs.push({
        sourceLessonId: section.lessons[i]!.id,
        targetLessonId: section.lessons[i + 1]!.id,
        relationshipType: 'next',
      })
    }
  }

  // Cross-section links: last lesson of section N -> first lesson of section N+1
  for (let i = 0; i < nonEmptySections.length - 1; i++) {
    const currentSection = nonEmptySections[i]!
    const nextSection = nonEmptySections[i + 1]!
    const lastLesson = currentSection.lessons[currentSection.lessons.length - 1]!
    const firstLesson = nextSection.lessons[0]!

    pairs.push({
      sourceLessonId: lastLesson.id,
      targetLessonId: firstLesson.id,
      relationshipType: 'next',
    })
  }

  // Single transaction: delete all old "next" links then create new ones
  await prisma.$transaction([
    prisma.lessonRelationship.deleteMany({
      where: {
        relationshipType: 'next',
        sourceLessonId: { in: allLessonIds },
      },
    }),
    ...(pairs.length > 0 ? [prisma.lessonRelationship.createMany({ data: pairs })] : []),
  ])
}

// ============ PROFESSIONS ============

editor.get('/professions', async (c) => {
  try {
    const user = c.get('user')
    const professions = await prisma.profession.findMany({
      where: { tenantId: user.tenantId },
      orderBy: { position: 'asc' },
      include: {
        _count: {
          select: { courses: true }
        }
      }
    })

    return c.json({ professions })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.post('/professions', async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { title, description, slug, iconPath } = body

    if (!title || !slug) {
      return c.json({ error: 'Title and slug are required' }, 400)
    }

    const profession = await prisma.profession.create({
      data: {
        tenantId: user.tenantId,
        title,
        description: description || null,
        slug,
        iconPath: iconPath || null,
        position: body.position || 0,
      }
    })

    return c.json({ profession }, 201)
  } catch (error) {
    return handleError(c, error)
  }
})

editor.patch('/professions/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = parseId(c.req.param('id'))
    const body = await c.req.json()

    // Verify ownership
    const existing = await prisma.profession.findUnique({
      where: { id }
    })

    if (!existing || existing.tenantId !== user.tenantId) {
      return c.json({ error: 'Profession not found' }, 404)
    }

    const profession = await prisma.profession.update({
      where: { id },
      data: {
        ...(body.title && { title: body.title }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.slug && { slug: body.slug }),
        ...(body.iconPath !== undefined && { iconPath: body.iconPath }),
        ...(body.position !== undefined && { position: body.position }),
      }
    })

    return c.json({ profession })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.delete('/professions/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = parseId(c.req.param('id'))
    const cascade = c.req.query('cascade') === 'true'

    // Verify ownership
    const existing = await prisma.profession.findUnique({
      where: { id }
    })

    if (!existing || existing.tenantId !== user.tenantId) {
      return c.json({ error: 'Profession not found' }, 404)
    }

    // Check if profession has courses
    const coursesCount = await prisma.course.count({
      where: { professionId: id }
    })

    if (coursesCount > 0 && !cascade) {
      // Count sections and lessons for the warning message
      const sectionsCount = await prisma.section.count({
        where: { course: { professionId: id } }
      })
      const lessonsCount = await prisma.lesson.count({
        where: { section: { course: { professionId: id } } }
      })
      return c.json({
        error: `Cannot delete profession: ${coursesCount} course(s) are linked to it. Please delete or reassign the courses first.`,
        coursesCount,
        sectionsCount,
        lessonsCount,
        requiresCascade: true
      }, 400)
    }

    const cleanup = await prepareContentCleanup(user.tenantId, { professionId: id })

    // Prisma will cascade delete courses, sections and lessons due to onDelete: Cascade in schema
    await prisma.profession.delete({
      where: { id }
    })
    void cleanup()

    return c.json({ success: true })
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ COURSES ============

editor.get('/courses', async (c) => {
  try {
    const user = c.get('user')
    const professionId = c.req.query('professionId')

    const courses = await prisma.course.findMany({
      where: {
        tenantId: user.tenantId,
        ...(professionId ? { professionId: Number(professionId) } : {})
      },
      orderBy: { position: 'asc' },
      include: {
        profession: {
          select: {
            id: true,
            title: true,
            slug: true,
          }
        },
        _count: {
          select: { sections: true }
        }
      }
    })

    return c.json({ courses })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.post('/courses', async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { title, description, slug, professionId, logoUrl } = body

    if (!title || !slug || !professionId) {
      return c.json({ error: 'Title, slug and professionId are required' }, 400)
    }

    // Verify profession belongs to tenant
    const profession = await prisma.profession.findUnique({
      where: { id: Number(professionId) }
    })

    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: 'Invalid profession' }, 400)
    }

    const isPublic = body.isPublic === true

    const course = await prisma.course.create({
      data: {
        tenantId: user.tenantId,
        title,
        slug,
        professionId: Number(professionId),
        description: description || null,
        logoUrl: logoUrl || null,
        position: body.position || 0,
        isActive: body.isActive !== undefined ? body.isActive : true,
        isPublic,
        metadata: (sanitizeMetadata(body.metadata) ?? undefined) as Prisma.InputJsonValue | undefined,
      },
      include: {
        profession: true
      }
    })

    // If course is public, enroll all active students in the school
    if (isPublic) {
      const students = await prisma.student.findMany({
        where: {
          tenantId: user.tenantId,
          status: 'active'
        },
        select: { id: true }
      })

      if (students.length > 0) {
        await prisma.enrollment.createMany({
          data: students.map(s => ({
            studentId: s.id,
            courseId: course.id,
            status: 'active' as const,
            startedAt: new Date()
          })),
          skipDuplicates: true
        })
      }
    }

    return c.json({ course }, 201)
  } catch (error) {
    return handleError(c, error)
  }
})

editor.patch('/courses/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = parseId(c.req.param('id'))
    const body = await c.req.json()

    // Verify ownership
    const existing = await prisma.course.findUnique({
      where: { id }
    })

    if (!existing || existing.tenantId !== user.tenantId) {
      return c.json({ error: 'Course not found' }, 404)
    }

    const updateData: any = {}

    if (body.title) updateData.title = body.title
    if (body.slug) updateData.slug = body.slug
    if (body.description !== undefined) updateData.description = body.description
    if (body.logoUrl !== undefined) updateData.logoUrl = body.logoUrl
    if (body.position !== undefined) updateData.position = body.position
    if (body.isActive !== undefined) updateData.isActive = body.isActive
    if (body.isPublic !== undefined) updateData.isPublic = body.isPublic
    if (body.metadata !== undefined) updateData.metadata = sanitizeMetadata(body.metadata)

    // Check if we're making the course public (was not public, now is public)
    const makingPublic = body.isPublic === true && !existing.isPublic

    const course = await prisma.course.update({
      where: { id },
      data: updateData,
      include: {
        profession: true
      }
    })

    // If making the course public, enroll all active students in the school
    if (makingPublic) {
      const students = await prisma.student.findMany({
        where: {
          tenantId: user.tenantId,
          status: 'active'
        },
        select: { id: true }
      })

      if (students.length > 0) {
        await prisma.enrollment.createMany({
          data: students.map(s => ({
            studentId: s.id,
            courseId: id,
            status: 'active' as const,
            startedAt: new Date()
          })),
          skipDuplicates: true
        })
      }
    }

    return c.json({ course })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.delete('/courses/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = parseId(c.req.param('id'))
    const cascade = c.req.query('cascade') === 'true'

    // Verify ownership
    const existing = await prisma.course.findUnique({
      where: { id }
    })

    if (!existing || existing.tenantId !== user.tenantId) {
      return c.json({ error: 'Course not found' }, 404)
    }

    // Check if course has sections
    const sectionsCount = await prisma.section.count({
      where: { courseId: id }
    })

    if (sectionsCount > 0 && !cascade) {
      // Count lessons too for the warning message
      const lessonsCount = await prisma.lesson.count({
        where: { section: { courseId: id } }
      })
      return c.json({
        error: `Cannot delete course: ${sectionsCount} section(s) are linked to it. Please delete the sections first.`,
        sectionsCount,
        lessonsCount,
        requiresCascade: true
      }, 400)
    }

    const cleanup = await prepareContentCleanup(user.tenantId, { courseId: id })

    // Prisma will cascade delete sections and lessons due to onDelete: Cascade in schema
    await prisma.course.delete({
      where: { id }
    })
    void cleanup()

    return c.json({ success: true })
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ SECTIONS ============

editor.get('/sections', async (c) => {
  try {
    const user = c.get('user')
    const courseId = c.req.query('courseId')

    if (!courseId) {
      return c.json({ error: 'courseId query parameter is required' }, 400)
    }

    // Verify course belongs to tenant
    const course = await prisma.course.findUnique({
      where: { id: Number(courseId) }
    })

    if (!course || course.tenantId !== user.tenantId) {
      return c.json({ error: 'Course not found' }, 404)
    }

    const sections = await prisma.section.findMany({
      where: { courseId: Number(courseId) },
      orderBy: { position: 'asc' },
      include: {
        _count: {
          select: { lessons: true }
        }
      }
    })

    return c.json({ sections })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.post('/sections', async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { title, courseId } = body

    if (!title || !courseId) {
      return c.json({ error: 'Title and courseId are required' }, 400)
    }

    // Verify course belongs to tenant
    const course = await prisma.course.findUnique({
      where: { id: Number(courseId) }
    })

    if (!course || course.tenantId !== user.tenantId) {
      return c.json({ error: 'Invalid course' }, 400)
    }

    const section = await prisma.section.create({
      data: {
        title,
        courseId: Number(courseId),
        position: body.position || 0,
        isActive: body.isActive !== undefined ? body.isActive : true,
      }
    })

    return c.json({ section }, 201)
  } catch (error) {
    return handleError(c, error)
  }
})

editor.patch('/sections/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = parseId(c.req.param('id'))
    const body = await c.req.json()

    // Verify ownership via course
    const section = await prisma.section.findUnique({
      where: { id },
      include: { course: true }
    })

    if (!section || section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Section not found' }, 404)
    }

    const updatedSection = await prisma.section.update({
      where: { id },
      data: {
        ...(body.title && { title: body.title }),
        ...(body.position !== undefined && { position: body.position }),
        ...(body.isActive !== undefined && { isActive: body.isActive }),
      }
    })

    // Rebuild "next" chain when section position changes
    if (body.position !== undefined) {
      await rebuildCourseNextChain(section.courseId)
    }

    return c.json({ section: updatedSection })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.delete('/sections/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = parseId(c.req.param('id'))
    const cascade = c.req.query('cascade') === 'true'

    // Verify ownership via course
    const section = await prisma.section.findUnique({
      where: { id },
      include: { course: true }
    })

    if (!section || section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Section not found' }, 404)
    }

    // Check if section has lessons
    const lessonsCount = await prisma.lesson.count({
      where: { sectionId: id }
    })

    if (lessonsCount > 0 && !cascade) {
      return c.json({
        error: `Cannot delete section: ${lessonsCount} lesson(s) are linked to it. Please delete the lessons first.`,
        lessonsCount,
        requiresCascade: true
      }, 400)
    }

    const cleanup = await prepareContentCleanup(user.tenantId, { sectionId: id })

    // Prisma will cascade delete lessons due to onDelete: Cascade in schema
    await prisma.section.delete({
      where: { id }
    })
    void cleanup()

    return c.json({ success: true })
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ LESSONS ============

editor.get('/lessons', async (c) => {
  try {
    const user = c.get('user')
    const sectionId = c.req.query('sectionId')

    if (!sectionId) {
      return c.json({ error: 'sectionId query parameter is required' }, 400)
    }

    // Verify section belongs to tenant
    const section = await prisma.section.findUnique({
      where: { id: Number(sectionId) },
      include: { course: true }
    })

    if (!section || section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Section not found' }, 404)
    }

    const lessons = await prisma.lesson.findMany({
      where: { sectionId: Number(sectionId) },
      orderBy: { position: 'asc' }
    })

    return c.json({ lessons })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.post('/lessons', async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { title, sectionId, type } = body

    if (!title || !sectionId || !type) {
      return c.json({ error: 'Title, sectionId and type are required' }, 400)
    }

    // Verify section belongs to tenant
    const section = await prisma.section.findUnique({
      where: { id: Number(sectionId) },
      include: { course: true }
    })

    if (!section || section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Invalid section' }, 400)
    }

    // Generate unique slug for the lesson within its course
    const baseSlug = generateSlug(title)
    let slug = baseSlug || `lesson-${Date.now()}`
    const existingSlugs = await prisma.lesson.findMany({
      where: { slug: { startsWith: baseSlug }, section: { courseId: section.courseId } },
      select: { slug: true },
    })
    const slugSet = new Set(existingSlugs.map(l => l.slug))
    if (slugSet.has(slug)) {
      let counter = 2
      while (slugSet.has(`${baseSlug}-${counter}`)) counter++
      slug = `${baseSlug}-${counter}`
    }

    const lesson = await prisma.lesson.create({
      data: {
        title,
        sectionId: Number(sectionId),
        type: type,
        slug,
        videoUrl: body.videoUrl || null,
        durationSec: body.durationSec || null,
        position: body.position || 0,
        isActive: body.isActive !== undefined ? body.isActive : true,
      }
    })

    // Rebuild "next" chain for the entire course (skip when creating from career graph)
    const skipRebuild = c.req.query('skipRebuild') === 'true'
    if (!skipRebuild) {
      await rebuildCourseNextChain(section.courseId)
    }

    return c.json({ lesson }, 201)
  } catch (error) {
    return handleError(c, error)
  }
})

editor.patch('/lessons/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = parseId(c.req.param('id'))
    const body = await c.req.json()

    // Verify ownership via section -> course
    const lesson = await prisma.lesson.findUnique({
      where: { id },
      include: { section: { include: { course: true } } }
    })

    if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Lesson not found' }, 404)
    }

    // Auto-generate slug when title changes and lesson has no custom slug
    let slugUpdate: { slug?: string } = {}
    if (body.slug !== undefined) {
      slugUpdate = { slug: body.slug }
    } else if (body.title && !lesson.slug) {
      const baseSlug = generateSlug(body.title)
      let slug = baseSlug || `lesson-${id}`
      const existingSlugs = await prisma.lesson.findMany({
        where: { slug: { startsWith: baseSlug }, section: { courseId: lesson.section.courseId }, id: { not: id } },
        select: { slug: true },
      })
      const slugSet = new Set(existingSlugs.map(l => l.slug))
      if (slugSet.has(slug)) {
        let counter = 2
        while (slugSet.has(`${baseSlug}-${counter}`)) counter++
        slug = `${baseSlug}-${counter}`
      }
      slugUpdate = { slug }
    }

    // If videoMeta.sources is provided, sync videoUrl from sources[0].url so
    // legacy consumers stay consistent. Validate basic shape on the way.
    let videoUrlOverride: string | null | undefined = undefined
    if (body.videoMeta !== undefined && body.videoMeta && Array.isArray(body.videoMeta.sources)) {
      const valid = body.videoMeta.sources.every(
        (s: any) => s && typeof s.id === 'string' && typeof s.kind === 'string' && typeof s.url === 'string'
      )
      if (!valid) {
        return c.json({ error: 'Invalid videoMeta.sources shape' }, 400)
      }
      videoUrlOverride = body.videoMeta.sources[0]?.url ?? null
    }

    // Compute removed sources before the update so we can clean their underlying
    // assets (Bunny videos, S3 files) after the DB write succeeds. Only acts when
    // the caller explicitly provided new videoMeta — avoids accidental deletes
    // on title-only edits.
    const oldMeta = (lesson.videoMeta ?? {}) as VideoMeta
    const oldSources: VideoSource[] = Array.isArray(oldMeta.sources) ? oldMeta.sources : []
    const removedSources: VideoSource[] = []
    if (body.videoMeta !== undefined) {
      const newMeta = (body.videoMeta ?? {}) as VideoMeta
      const newSources: VideoSource[] = Array.isArray(newMeta.sources) ? newMeta.sources : []
      const newIds = new Set(newSources.map(s => s.id))
      for (const src of oldSources) {
        if (!newIds.has(src.id)) removedSources.push(src)
      }
    }

    const updatedLesson = await prisma.lesson.update({
      where: { id },
      data: {
        ...(body.title && { title: body.title }),
        ...(body.type && { type: body.type }),
        ...slugUpdate,
        ...(body.videoUrl !== undefined && { videoUrl: body.videoUrl, transcript: Prisma.DbNull }),
        ...(videoUrlOverride !== undefined && { videoUrl: videoUrlOverride }),
        ...(body.videoMeta !== undefined && { videoMeta: body.videoMeta }),
        ...(body.durationSec !== undefined && { durationSec: body.durationSec }),
        ...(body.position !== undefined && { position: body.position }),
        ...(body.isActive !== undefined && { isActive: body.isActive }),
      }
    })

    // Fire-and-forget cleanup of removed sources. Failures are logged but don't
    // bubble up — the DB is already correct, the worst case is an orphaned blob.
    if (removedSources.length > 0) {
      void cleanupRemovedSources(user.tenantId, removedSources)
    }

    // Rebuild "next" chain when position changes (skip during batch reorder)
    if (body.position !== undefined && c.req.query('skipRebuild') !== 'true') {
      await rebuildCourseNextChain(lesson.section.courseId)
    }

    return c.json({ lesson: updatedLesson })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.delete('/lessons/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = parseId(c.req.param('id'))

    // Verify ownership via section -> course
    const lesson = await prisma.lesson.findUnique({
      where: { id },
      include: { section: { include: { course: true } } }
    })

    if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Lesson not found' }, 404)
    }

    const courseId = lesson.section.courseId

    // Capture files and video sources before the delete, clean them up after it
    const cleanup = await prepareContentCleanup(user.tenantId, { lessonId: id })

    await prisma.lesson.delete({
      where: { id }
    })
    void cleanup()

    // Rebuild "next" chain after deletion
    await rebuildCourseNextChain(courseId)

    return c.json({ success: true })
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ CONTENT BLOCKS ============

editor.get('/lessons/:lessonId/content-blocks', async (c) => {
  try {
    const user = c.get('user')
    const lessonId = parseId(c.req.param('lessonId'))

    // Verify lesson belongs to tenant
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { section: { include: { course: true } } }
    })

    if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Lesson not found' }, 404)
    }

    const contentBlocks = await prisma.contentBlock.findMany({
      where: { lessonId },
      // Same tie-break as the student view, so the editor shows the real order
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }]
    })

    // Resolve shared block references (tenant-scoped)
    const sourceIds = contentBlocks
      .filter((b: any) => b.sharing?.sourceId)
      .map((b: any) => (b.sharing as any).sourceId)

    const sources = sourceIds.length > 0
      ? await prisma.contentBlock.findMany({
          where: {
            id: { in: sourceIds },
            lesson: { section: { course: { tenantId: user.tenantId } } },
          },
        })
      : []
    const sourceMap = Object.fromEntries(sources.map((s) => [s.id, s]))

    const resolved = contentBlocks.map((block: any) => {
      const source = block.sharing?.sourceId ? sourceMap[(block.sharing as any).sourceId] : null
      return {
        ...block,
        type: source?.type ?? block.type,
        content: source?.content ?? block.content,
        mediaUrl: source?.mediaUrl ?? block.mediaUrl,
        sharing: block.sharing ? {
          ...(block.sharing as any),
          sourceName: source?.sharing ? (source.sharing as any).name ?? null : null,
        } : null,
      }
    })

    return c.json({ contentBlocks: resolved })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.post('/lessons/:lessonId/content-blocks', async (c) => {
  try {
    const user = c.get('user')
    const lessonId = parseId(c.req.param('lessonId'))
    const body = await c.req.json()
    const { type, content, position } = body

    if (!type) {
      return c.json({ error: 'Type is required' }, 400)
    }

    // Verify lesson belongs to tenant
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { section: { include: { course: true } } }
    })

    if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Lesson not found' }, 404)
    }

    const contentBlock = await prisma.contentBlock.create({
      data: {
        lessonId,
        type,
        content: content || null,
        position: position || 0,
      }
    })

    return c.json({ contentBlock }, 201)
  } catch (error) {
    return handleError(c, error)
  }
})

editor.patch('/content-blocks/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = c.req.param('id')
    const body = await c.req.json()

    // Verify ownership via lesson -> section -> course
    const contentBlock = await prisma.contentBlock.findUnique({
      where: { id },
      include: { lesson: { include: { section: { include: { course: true } } } } }
    })

    if (!contentBlock || contentBlock.lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Content block not found' }, 404)
    }

    const updatedBlock = await prisma.contentBlock.update({
      where: { id },
      data: {
        ...(body.type && { type: body.type }),
        ...(body.content !== undefined && { content: body.content }),
        ...(body.mediaUrl !== undefined && { mediaUrl: body.mediaUrl }),
        ...(body.position !== undefined && { position: body.position }),
        ...(body.isActive !== undefined && { isActive: body.isActive }),
      }
    })

    return c.json({ contentBlock: updatedBlock })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.delete('/content-blocks/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = c.req.param('id')

    // Verify ownership via lesson -> section -> course
    const contentBlock = await prisma.contentBlock.findUnique({
      where: { id },
      include: { lesson: { include: { section: { include: { course: true } } } } }
    })

    if (!contentBlock || contentBlock.lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Content block not found' }, 404)
    }

    const cleanup = await prepareContentCleanup(user.tenantId, { blockIds: [id] })

    // If this is a shared source block, snapshot content into all references before deleting
    await prisma.$transaction(async (tx) => {
      if (contentBlock.sharing && (contentBlock.sharing as any).name && !(contentBlock.sharing as any).sourceId) {
        const refs = await tx.contentBlock.findMany({
          where: {
            sharing: { path: ['sourceId'], equals: id },
            lesson: { section: { course: { tenantId: user.tenantId } } },
          }
        })
        for (const ref of refs) {
          await tx.contentBlock.update({
            where: { id: ref.id },
            data: {
              content: contentBlock.content ?? Prisma.JsonNull,
              type: contentBlock.type,
              mediaUrl: contentBlock.mediaUrl,
              sharing: Prisma.JsonNull,
            }
          })
        }
      }

      await tx.contentBlock.delete({
        where: { id }
      })
    })
    void cleanup()

    return c.json({ success: true })
  } catch (error) {
    return handleError(c, error)
  }
})

// Batch update content blocks (for reordering)
editor.put('/lessons/:lessonId/content-blocks', async (c) => {
  try {
    const user = c.get('user')
    const lessonId = parseId(c.req.param('lessonId'))
    const body = await c.req.json()
    const { blocks } = body

    if (!Array.isArray(blocks)) {
      return c.json({ error: 'blocks array is required' }, 400)
    }

    // Verify lesson belongs to tenant
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { section: { include: { course: true } } }
    })

    if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: 'Lesson not found' }, 404)
    }

    // Collect IDs of existing blocks that are being kept
    const existingBlockIds: string[] = blocks
      .filter((block: any) => block.id && !block.id.startsWith('temp-'))
      .map((block: any) => block.id)

    // Every non-temp id must already belong to THIS lesson (which is verified
    // to belong to the caller's tenant above). Without this check a teacher of
    // any tenant could overwrite another tenant's blocks by id.
    if (existingBlockIds.length > 0) {
      const ownBlocks = await prisma.contentBlock.findMany({
        where: { lessonId, id: { in: existingBlockIds } },
        select: { id: true },
      })
      const ownIds = new Set(ownBlocks.map((b) => b.id))
      const foreign = existingBlockIds.filter((id) => !ownIds.has(id))
      if (foreign.length > 0) {
        return c.json({ error: 'Some blocks do not belong to this lesson' }, 400)
      }
    }

    // Validate sourceIds belong to the same tenant
    const newSourceIds = blocks
      .filter((block: any) => block.id?.startsWith('temp-') && block.sharing?.sourceId)
      .map((block: any) => block.sharing.sourceId as string)

    if (newSourceIds.length > 0) {
      const validSources = await prisma.contentBlock.findMany({
        where: {
          id: { in: newSourceIds },
          lesson: { section: { course: { tenantId: user.tenantId } } },
        },
        select: { id: true },
      })
      const validIds = new Set(validSources.map((s) => s.id))
      const invalid = newSourceIds.filter((id) => !validIds.has(id))
      if (invalid.length > 0) {
        return c.json({ error: 'Invalid sourceId references' }, 400)
      }
    }

    // Run everything in a single transaction
    let deletedBlockIds: string[] = []
    const results = await prisma.$transaction(async (tx) => {
      // Snapshot shared source blocks into their references before deleting
      const blocksToDelete = await tx.contentBlock.findMany({
        where: { lessonId, id: { notIn: existingBlockIds } }
      })
      deletedBlockIds = blocksToDelete.map((b) => b.id)
      for (const delBlock of blocksToDelete) {
        if (delBlock.sharing && (delBlock.sharing as any).name && !(delBlock.sharing as any).sourceId) {
          const refs = await tx.contentBlock.findMany({
            where: {
              sharing: { path: ['sourceId'], equals: delBlock.id },
              lesson: { section: { course: { tenantId: user.tenantId } } },
            }
          })
          for (const ref of refs) {
            await tx.contentBlock.update({
              where: { id: ref.id },
              data: {
                content: delBlock.content ?? Prisma.JsonNull,
                type: delBlock.type,
                mediaUrl: delBlock.mediaUrl,
                sharing: Prisma.JsonNull,
              }
            })
          }
        }
      }

      // Delete blocks that belong to this lesson but are not in the incoming list
      await tx.contentBlock.deleteMany({
        where: {
          lessonId,
          id: { notIn: existingBlockIds },
        }
      })

      // Update/create blocks
      const contentBlocks = []
      for (const block of blocks) {
        if (block.id && !block.id.startsWith('temp-')) {
          // Update existing block — for linked blocks only update position/isActive
          const isLinked = block.sharing?.sourceId
          // lessonId in the where clause is defence in depth: the update
          // fails (P2025) instead of touching a block from another lesson.
          const updated = await tx.contentBlock.update({
            where: { id: block.id, lessonId },
            data: isLinked ? {
              position: block.position,
              isActive: block.isActive !== undefined ? block.isActive : true,
            } : {
              type: block.type,
              content: block.content,
              mediaUrl: block.mediaUrl,
              position: block.position,
              isActive: block.isActive !== undefined ? block.isActive : true,
            }
          })
          contentBlocks.push(updated)
        } else {
          // Create new block (may include sharing for linked blocks)
          const created = await tx.contentBlock.create({
            data: {
              lessonId,
              type: block.type,
              content: block.content || null,
              mediaUrl: block.mediaUrl || null,
              position: block.position || 0,
              isActive: block.isActive !== undefined ? block.isActive : true,
              ...(block.sharing?.sourceId && { sharing: { sourceId: block.sharing.sourceId } }),
            }
          })
          contentBlocks.push(created)
        }
      }

      return contentBlocks
    })

    // storage_files rows outlive the blocks, so they can be looked up afterwards
    if (deletedBlockIds.length > 0) {
      void prepareContentCleanup(user.tenantId, { blockIds: deletedBlockIds }).then((cleanup) => cleanup())
    }

    return c.json({ contentBlocks: results })
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ ENROLLMENTS ============

editor.get('/enrollments', async (c) => {
  try {
    const user = c.get('user')
    const courseId = c.req.query('courseId')
    const studentId = c.req.query('studentId')

    // Always scope to the caller's tenant: without a courseId this used to
    // return enrollments (with full student rows) from every tenant.
    const where: any = { course: { tenantId: user.tenantId } }

    if (courseId) {
      // Verify course belongs to tenant
      const course = await prisma.course.findUnique({
        where: { id: Number(courseId) }
      })
      if (!course || course.tenantId !== user.tenantId) {
        return c.json({ error: 'Course not found' }, 404)
      }
      where.courseId = Number(courseId)
    }

    if (studentId) {
      where.studentId = studentId
    }

    const enrollments = await prisma.enrollment.findMany({
      where,
      include: {
        course: true,
        student: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            status: true,
            avatarUrl: true,
            tenantId: true,
            createdAt: true,
          }
        }
      }
    })

    return c.json({ enrollments })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.post('/enrollments', async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { studentId, courseId } = body

    if (!studentId || !courseId) {
      return c.json({ error: 'studentId and courseId are required' }, 400)
    }

    // Verify course belongs to tenant
    const course = await prisma.course.findUnique({
      where: { id: Number(courseId) }
    })

    if (!course || course.tenantId !== user.tenantId) {
      return c.json({ error: 'Course not found' }, 404)
    }

    // Try to find student, or create a shadow student record for staff members
    let student = await prisma.student.findUnique({
      where: { id: studentId }
    })

    if (!student) {
      // Check if this is a staff member - create shadow student record
      const staff = await prisma.staff.findUnique({
        where: { id: studentId }
      })

      if (staff && staff.tenantId === user.tenantId) {
        // Create shadow student record for staff member
        student = await prisma.student.create({
          data: {
            id: studentId,
            tenantId: user.tenantId,
            email: staff.email,
            passwordHash: staff.passwordHash,
          }
        })
      } else {
        return c.json({ error: 'Student not found' }, 404)
      }
    }

    if (student.tenantId !== user.tenantId) {
      return c.json({ error: 'Student not found' }, 404)
    }

    // Check if enrollment already exists
    const existing = await prisma.enrollment.findUnique({
      where: {
        studentId_courseId: {
          studentId,
          courseId: Number(courseId)
        }
      }
    })

    if (existing) {
      return c.json({ enrollment: existing })
    }

    const enrollment = await prisma.enrollment.create({
      data: {
        studentId,
        courseId: Number(courseId),
        status: 'active'
      }
    })

    return c.json({ enrollment }, 201)
  } catch (error) {
    return handleError(c, error)
  }
})

editor.delete('/enrollments/:studentId/:courseId', async (c) => {
  try {
    const user = c.get('user')
    const studentId = c.req.param('studentId')
    const courseId = parseId(c.req.param('courseId'))

    // Verify course belongs to tenant
    const course = await prisma.course.findUnique({
      where: { id: courseId }
    })

    if (!course || course.tenantId !== user.tenantId) {
      return c.json({ error: 'Course not found' }, 404)
    }

    await prisma.enrollment.delete({
      where: {
        studentId_courseId: {
          studentId,
          courseId
        }
      }
    }).catch(() => {
      // Ignore if not found
    })

    return c.json({ success: true })
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ GLOSSARY ============

async function ensureUniqueGlossarySlug(
  professionId: number,
  baseSlug: string,
  excludeId?: string,
): Promise<string> {
  const safeBase = baseSlug || `term-${Date.now()}`
  const existing = await prisma.glossaryTerm.findMany({
    where: {
      professionId,
      slug: { startsWith: safeBase },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { slug: true },
  })
  const taken = new Set(existing.map((t) => t.slug))
  if (!taken.has(safeBase)) return safeBase
  let counter = 2
  while (taken.has(`${safeBase}-${counter}`)) counter++
  return `${safeBase}-${counter}`
}

editor.get('/glossary', async (c) => {
  try {
    const user = c.get('user')
    const professionIdParam = c.req.query('professionId')
    if (!professionIdParam) {
      return c.json({ error: 'professionId is required' }, 400)
    }
    const professionId = Number(professionIdParam)
    if (!Number.isInteger(professionId) || professionId <= 0) {
      return c.json({ error: 'Invalid professionId' }, 400)
    }

    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
      select: { tenantId: true },
    })
    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: 'Profession not found' }, 404)
    }

    const terms = await prisma.glossaryTerm.findMany({
      where: { professionId },
      orderBy: { title: 'asc' },
    })
    return c.json({ terms })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.post('/glossary', async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { professionId, title, shortDefinition } = body

    if (!professionId || !title || !shortDefinition) {
      return c.json({ error: 'professionId, title and shortDefinition are required' }, 400)
    }
    if (!Number.isInteger(professionId) || professionId <= 0) {
      return c.json({ error: 'Invalid professionId' }, 400)
    }

    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
      select: { tenantId: true },
    })
    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: 'Profession not found' }, 404)
    }

    const linkedCourseIds: number[] = Array.isArray(body.linkedCourseIds)
      ? body.linkedCourseIds.filter((id: unknown) => Number.isInteger(id) && (id as number) > 0)
      : []
    if (linkedCourseIds.length > 0) {
      const validCount = await prisma.course.count({
        where: { id: { in: linkedCourseIds }, professionId, tenantId: user.tenantId },
      })
      if (validCount !== linkedCourseIds.length) {
        return c.json({ error: 'Invalid linkedCourseIds' }, 400)
      }
    }

    const slug = await ensureUniqueGlossarySlug(professionId, generateSlug(title))

    const term = await prisma.glossaryTerm.create({
      data: {
        professionId,
        title,
        slug,
        shortDefinition,
        content: body.content ?? Prisma.JsonNull,
        linkedCourseIds,
        isActive: body.isActive !== undefined ? !!body.isActive : true,
      },
    })

    return c.json({ term }, 201)
  } catch (error) {
    return handleError(c, error)
  }
})

editor.put('/glossary/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = c.req.param('id')
    const body = await c.req.json()

    const existing = await prisma.glossaryTerm.findUnique({
      where: { id },
      include: { profession: { select: { tenantId: true } } },
    })
    if (!existing || existing.profession.tenantId !== user.tenantId) {
      return c.json({ error: 'Term not found' }, 404)
    }

    const data: Prisma.GlossaryTermUpdateInput = {}

    if (body.title !== undefined) {
      data.title = body.title
      if (body.slug === undefined) {
        data.slug = await ensureUniqueGlossarySlug(
          existing.professionId,
          generateSlug(body.title),
          existing.id,
        )
      }
    }
    if (body.slug !== undefined) {
      data.slug = await ensureUniqueGlossarySlug(
        existing.professionId,
        generateSlug(body.slug) || body.slug,
        existing.id,
      )
    }
    if (body.shortDefinition !== undefined) data.shortDefinition = body.shortDefinition
    if (body.content !== undefined) data.content = body.content ?? Prisma.JsonNull
    if (body.isActive !== undefined) data.isActive = !!body.isActive
    if (Array.isArray(body.linkedCourseIds)) {
      const linkedCourseIds: number[] = body.linkedCourseIds.filter(
        (cid: unknown) => Number.isInteger(cid) && (cid as number) > 0,
      )
      if (linkedCourseIds.length > 0) {
        const validCount = await prisma.course.count({
          where: {
            id: { in: linkedCourseIds },
            professionId: existing.professionId,
            tenantId: user.tenantId,
          },
        })
        if (validCount !== linkedCourseIds.length) {
          return c.json({ error: 'Invalid linkedCourseIds' }, 400)
        }
      }
      data.linkedCourseIds = linkedCourseIds
    }

    const term = await prisma.glossaryTerm.update({ where: { id }, data })
    return c.json({ term })
  } catch (error) {
    return handleError(c, error)
  }
})

editor.delete('/glossary/:id', async (c) => {
  try {
    const user = c.get('user')
    const id = c.req.param('id')

    const existing = await prisma.glossaryTerm.findUnique({
      where: { id },
      include: { profession: { select: { tenantId: true } } },
    })
    if (!existing || existing.profession.tenantId !== user.tenantId) {
      return c.json({ error: 'Term not found' }, 404)
    }

    // Rich text keeps term links as data-glossary-term-id="<uuid>" inside JSON,
    // so a hard delete would leave dangling links that students see as
    // "term not found". Refuse while anything still points at the term.
    const pattern = `%${existing.id}%`
    const [lessons, terms] = await Promise.all([
      prisma.$queryRaw<{ id: number; title: string; courseTitle: string }[]>`
        SELECT DISTINCT l.id, l.title, c.title AS "courseTitle"
        FROM content_blocks cb
        JOIN lessons l ON l.id = cb.lesson_id
        JOIN sections s ON s.id = l.section_id
        JOIN courses c ON c.id = s.course_id
        WHERE c.tenant_id = ${user.tenantId}::uuid
          AND cb.content::text LIKE ${pattern}
        ORDER BY c.title, l.title
        LIMIT 20`,
      prisma.$queryRaw<{ id: string; title: string }[]>`
        SELECT gt.id, gt.title
        FROM glossary_terms gt
        JOIN professions p ON p.id = gt.profession_id
        WHERE p.tenant_id = ${user.tenantId}::uuid
          AND gt.id <> ${existing.id}::uuid
          AND gt.content::text LIKE ${pattern}
        ORDER BY gt.title
        LIMIT 20`,
    ])
    if (lessons.length > 0 || terms.length > 0) {
      return c.json({ error: 'Term is in use', code: 'TERM_IN_USE', usage: { lessons, terms } }, 409)
    }

    await prisma.glossaryTerm.delete({ where: { id } })
    return c.json({ success: true })
  } catch (error) {
    return handleError(c, error)
  }
})

export default editor
