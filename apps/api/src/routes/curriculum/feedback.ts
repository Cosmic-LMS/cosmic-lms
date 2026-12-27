import { Hono } from 'hono'
import { FeedbackTarget, LessonReaction, Prisma } from '@prisma/client'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import {
    getStudentIdForUser,
    handleError,
    hasAdminAccess,
    isAdmin,
    parseId,
    verifyCourseTenant,
    verifyLessonTenant,
    verifySectionTenant,
} from './utils'

type AuthContext = { Variables: { user: UserContext } }

const app = new Hono<AuthContext>()

const REACTIONS = ['fire', 'ok', 'boring', 'hard', 'broken'] as const

function isReaction(v: unknown): v is LessonReaction {
    return typeof v === 'string' && (REACTIONS as readonly string[]).includes(v)
}

// POST /feedback/lesson — save reaction (+ optional comment) for a lesson
app.post('/lesson', async (c) => {
    try {
        const user = c.get('user')
        const body = await c.req.json()
        const lessonId = Number(body.lessonId)
        const reaction = body.reaction
        const comment = typeof body.comment === 'string' ? body.comment.trim() || null : null

        if (!Number.isFinite(lessonId) || lessonId <= 0) {
            return c.json({ error: 'lessonId is required' }, 400)
        }
        if (!isReaction(reaction)) {
            return c.json({ error: `reaction must be one of: ${REACTIONS.join(', ')}` }, 400)
        }

        const lesson = await verifyLessonTenant(lessonId, user.tenantId)
        if (!lesson) return c.json({ error: 'Lesson not found' }, 404)

        const studentId = await getStudentIdForUser(user)
        if (!studentId) return c.json({ error: 'Student profile required' }, 400)

        const feedback = await prisma.feedback.upsert({
            where: {
                studentId_targetType_targetId: {
                    studentId,
                    targetType: 'lesson',
                    targetId: lessonId,
                },
            },
            update: { reaction, comment },
            create: {
                studentId,
                targetType: 'lesson',
                targetId: lessonId,
                reaction,
                comment,
            },
        })

        return c.json({ feedback: serialize(feedback) })
    } catch (err) {
        return handleError(c, err)
    }
})

// GET /feedback/lesson/:lessonId — fetch own reaction (or null)
app.get('/lesson/:lessonId', async (c) => {
    try {
        const user = c.get('user')
        const lessonId = parseId(c.req.param('lessonId'))

        const studentId = await getStudentIdForUser(user)
        if (!studentId) return c.json({ feedback: null })

        const feedback = await prisma.feedback.findUnique({
            where: {
                studentId_targetType_targetId: {
                    studentId,
                    targetType: 'lesson',
                    targetId: lessonId,
                },
            },
        })

        return c.json({ feedback: feedback ? serialize(feedback) : null })
    } catch (err) {
        return handleError(c, err)
    }
})

// POST /feedback/module — NPS + tags + comment for a section
app.post('/module', async (c) => {
    try {
        const user = c.get('user')
        const body = await c.req.json()
        const sectionId = Number(body.sectionId)
        const nps = Number(body.nps)
        const tags: string[] = Array.isArray(body.tags) ? body.tags.filter((t: unknown) => typeof t === 'string') : []
        const comment = typeof body.comment === 'string' ? body.comment.trim() || null : null

        if (!Number.isFinite(sectionId) || sectionId <= 0) {
            return c.json({ error: 'sectionId is required' }, 400)
        }
        if (!Number.isInteger(nps) || nps < 1 || nps > 10) {
            return c.json({ error: 'nps must be an integer between 1 and 10' }, 400)
        }

        const section = await verifySectionTenant(sectionId, user.tenantId)
        if (!section) return c.json({ error: 'Section not found' }, 404)

        const studentId = await getStudentIdForUser(user)
        if (!studentId) return c.json({ error: 'Student profile required' }, 400)

        const feedback = await prisma.feedback.upsert({
            where: {
                studentId_targetType_targetId: {
                    studentId,
                    targetType: 'section',
                    targetId: sectionId,
                },
            },
            update: { nps, tags, comment },
            create: {
                studentId,
                targetType: 'section',
                targetId: sectionId,
                nps,
                tags,
                comment,
            },
        })

        return c.json({ feedback: serialize(feedback) })
    } catch (err) {
        return handleError(c, err)
    }
})

// GET /feedback/module/:sectionId — own response
app.get('/module/:sectionId', async (c) => {
    try {
        const user = c.get('user')
        const sectionId = parseId(c.req.param('sectionId'))

        const studentId = await getStudentIdForUser(user)
        if (!studentId) return c.json({ feedback: null })

        const feedback = await prisma.feedback.findUnique({
            where: {
                studentId_targetType_targetId: {
                    studentId,
                    targetType: 'section',
                    targetId: sectionId,
                },
            },
        })

        return c.json({ feedback: feedback ? serialize(feedback) : null })
    } catch (err) {
        return handleError(c, err)
    }
})

// POST /feedback/course — NPS for a whole course (final feedback)
app.post('/course', async (c) => {
    try {
        const user = c.get('user')
        const body = await c.req.json()
        const courseId = Number(body.courseId)
        const nps = Number(body.nps)
        const tags: string[] = Array.isArray(body.tags) ? body.tags.filter((t: unknown) => typeof t === 'string') : []
        const comment = typeof body.comment === 'string' ? body.comment.trim() || null : null

        if (!Number.isFinite(courseId) || courseId <= 0) {
            return c.json({ error: 'courseId is required' }, 400)
        }
        if (!Number.isInteger(nps) || nps < 1 || nps > 10) {
            return c.json({ error: 'nps must be an integer between 1 and 10' }, 400)
        }

        const course = await verifyCourseTenant(courseId, user.tenantId)
        if (!course) return c.json({ error: 'Course not found' }, 404)

        const studentId = await getStudentIdForUser(user)
        if (!studentId) return c.json({ error: 'Student profile required' }, 400)

        const feedback = await prisma.feedback.upsert({
            where: {
                studentId_targetType_targetId: {
                    studentId,
                    targetType: 'course',
                    targetId: courseId,
                },
            },
            update: { nps, tags, comment },
            create: {
                studentId,
                targetType: 'course',
                targetId: courseId,
                nps,
                tags,
                comment,
            },
        })

        return c.json({ feedback: serialize(feedback) })
    } catch (err) {
        return handleError(c, err)
    }
})

// GET /feedback/course/:courseId — own response (cooldown check)
app.get('/course/:courseId', async (c) => {
    try {
        const user = c.get('user')
        const courseId = parseId(c.req.param('courseId'))

        const studentId = await getStudentIdForUser(user)
        if (!studentId) return c.json({ feedback: null })

        const feedback = await prisma.feedback.findUnique({
            where: {
                studentId_targetType_targetId: {
                    studentId,
                    targetType: 'course',
                    targetId: courseId,
                },
            },
        })

        return c.json({ feedback: feedback ? serialize(feedback) : null })
    } catch (err) {
        return handleError(c, err)
    }
})

// =================== ADMIN AGGREGATION ===================
// All endpoints below require admin/teacher access; tenant scoped.

const RECENT_COMMENTS_LIMIT = 10
const HOT_SPOT_MIN_TOTAL = 5
const HOT_SPOT_MIN_NEGATIVE_RATIO = 0.3
const INBOX_DEFAULT_LIMIT = 50
const INBOX_MAX_LIMIT = 200

// GET /feedback/admin/lessons — per-lesson reaction breakdown for current tenant
app.get('/admin/lessons', async (c) => {
    try {
        const user = c.get('user')
        if (!hasAdminAccess(user)) return c.json({ error: 'Forbidden' }, 403)

        const records = await prisma.feedback.findMany({
            where: {
                targetType: 'lesson',
                student: { tenantId: user.tenantId },
            },
            orderBy: { updatedAt: 'desc' },
        })

        // Look up lesson titles in one shot
        const lessonIds = Array.from(new Set(records.map((r) => r.targetId)))
        const lessons = await prisma.lesson.findMany({
            where: { id: { in: lessonIds } },
            select: {
                id: true,
                title: true,
                section: { select: { title: true, course: { select: { title: true } } } },
            },
        })
        const lessonById = new Map(lessons.map((l) => [l.id, l]))

        // Group records by lessonId
        const grouped = new Map<number, typeof records>()
        for (const r of records) {
            const arr = grouped.get(r.targetId) ?? []
            arr.push(r)
            grouped.set(r.targetId, arr)
        }

        const items = Array.from(grouped.entries()).map(([lessonId, items]) => {
            const counts = { fire: 0, ok: 0, boring: 0, hard: 0, broken: 0 }
            const comments: Array<{ comment: string; reaction: string; createdAt: string }> = []
            for (const f of items) {
                if (f.reaction) counts[f.reaction] += 1
                if (f.comment) {
                    comments.push({
                        comment: f.comment,
                        reaction: f.reaction ?? 'unknown',
                        createdAt: f.createdAt.toISOString(),
                    })
                }
            }
            const total = items.length
            const negative = counts.boring + counts.hard + counts.broken
            const negativeRatio = total > 0 ? negative / total : 0
            const lesson = lessonById.get(lessonId)
            // Hot spot = enough signal AND high share of negative reactions.
            // 5 reactions and 30% threshold mirror what the admin UI surfaces.
            const isHotSpot = total >= HOT_SPOT_MIN_TOTAL && negativeRatio >= HOT_SPOT_MIN_NEGATIVE_RATIO
            return {
                lessonId,
                lessonTitle: lesson?.title ?? null,
                sectionTitle: lesson?.section?.title ?? null,
                courseTitle: lesson?.section?.course?.title ?? null,
                total,
                counts,
                negativeRatio,
                isHotSpot,
                recentComments: comments.slice(0, RECENT_COMMENTS_LIMIT),
            }
        })

        // Sort by hot-spot first, then by negative ratio, ties broken by total desc.
        items.sort((a, b) => {
            if (a.isHotSpot !== b.isHotSpot) return a.isHotSpot ? -1 : 1
            return b.negativeRatio - a.negativeRatio || b.total - a.total
        })

        return c.json({ items })
    } catch (err) {
        return handleError(c, err)
    }
})

// GET /feedback/admin/modules — per-section NPS + tag distribution
app.get('/admin/modules', async (c) => {
    try {
        const user = c.get('user')
        if (!hasAdminAccess(user)) return c.json({ error: 'Forbidden' }, 403)

        const records = await prisma.feedback.findMany({
            where: {
                targetType: 'section',
                student: { tenantId: user.tenantId },
            },
            orderBy: { updatedAt: 'desc' },
        })

        const sectionIds = Array.from(new Set(records.map((r) => r.targetId)))
        const sections = await prisma.section.findMany({
            where: { id: { in: sectionIds } },
            select: { id: true, title: true, course: { select: { title: true } } },
        })
        const sectionById = new Map(sections.map((s) => [s.id, s]))

        const grouped = new Map<number, typeof records>()
        for (const r of records) {
            const arr = grouped.get(r.targetId) ?? []
            arr.push(r)
            grouped.set(r.targetId, arr)
        }

        const items = Array.from(grouped.entries()).map(([sectionId, items]) => {
            const npsValues = items.map((r) => r.nps).filter((v): v is number => typeof v === 'number')
            const avgNps = npsValues.length > 0 ? npsValues.reduce((a, b) => a + b, 0) / npsValues.length : null
            const tagCounts: Record<string, number> = {}
            const comments: Array<{ comment: string; nps: number | null; createdAt: string }> = []
            for (const r of items) {
                for (const tag of r.tags) tagCounts[tag] = (tagCounts[tag] ?? 0) + 1
                if (r.comment) {
                    comments.push({
                        comment: r.comment,
                        nps: r.nps,
                        createdAt: r.createdAt.toISOString(),
                    })
                }
            }
            const section = sectionById.get(sectionId)
            return {
                sectionId,
                sectionTitle: section?.title ?? null,
                courseTitle: section?.course?.title ?? null,
                total: items.length,
                avgNps,
                tagCounts,
                recentComments: comments.slice(0, RECENT_COMMENTS_LIMIT),
            }
        })

        items.sort((a, b) => (a.avgNps ?? 11) - (b.avgNps ?? 11))

        return c.json({ items })
    } catch (err) {
        return handleError(c, err)
    }
})

// GET /feedback/admin/courses — per-course NPS aggregation
app.get('/admin/courses', async (c) => {
    try {
        const user = c.get('user')
        if (!hasAdminAccess(user)) return c.json({ error: 'Forbidden' }, 403)

        const records = await prisma.feedback.findMany({
            where: {
                targetType: 'course',
                student: { tenantId: user.tenantId },
            },
            orderBy: { updatedAt: 'desc' },
        })

        const courseIds = Array.from(new Set(records.map((r) => r.targetId)))
        const courses = await prisma.course.findMany({
            where: { id: { in: courseIds }, tenantId: user.tenantId },
            select: { id: true, title: true },
        })
        const courseById = new Map(courses.map((c) => [c.id, c]))

        const grouped = new Map<number, typeof records>()
        for (const r of records) {
            const arr = grouped.get(r.targetId) ?? []
            arr.push(r)
            grouped.set(r.targetId, arr)
        }

        const items = Array.from(grouped.entries()).map(([courseId, items]) => {
            const npsValues = items.map((r) => r.nps).filter((v): v is number => typeof v === 'number')
            const avgNps = npsValues.length > 0 ? npsValues.reduce((a, b) => a + b, 0) / npsValues.length : null
            const comments: Array<{ comment: string; nps: number | null; createdAt: string }> = []
            for (const r of items) {
                if (r.comment) {
                    comments.push({
                        comment: r.comment,
                        nps: r.nps,
                        createdAt: r.createdAt.toISOString(),
                    })
                }
            }
            return {
                courseId,
                courseTitle: courseById.get(courseId)?.title ?? null,
                total: items.length,
                avgNps,
                recentComments: comments.slice(0, RECENT_COMMENTS_LIMIT),
            }
        })

        items.sort((a, b) => (a.avgNps ?? 11) - (b.avgNps ?? 11))

        return c.json({ items })
    } catch (err) {
        return handleError(c, err)
    }
})

// =================== ADMIN INBOX (per-feedback review) ===================

// Review state lives inline in `feedback.review` as
// `{ status, note?, at, by, byEmail? }` (null = "new").
type ReviewStatus = 'reviewed' | 'action_needed' | 'resolved' | 'wont_fix'
const REVIEW_STATUSES: ReviewStatus[] = ['reviewed', 'action_needed', 'resolved', 'wont_fix']
type ReviewState = {
    status: ReviewStatus
    note?: string | null
    at: string
    by?: string
    byEmail?: string
}
function parseReview(value: Prisma.JsonValue | null): ReviewState | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null
    const obj = value as Record<string, unknown>
    const status = obj.status
    if (typeof status !== 'string' || !REVIEW_STATUSES.includes(status as ReviewStatus)) return null
    return {
        status: status as ReviewStatus,
        note: typeof obj.note === 'string' ? obj.note : null,
        at: typeof obj.at === 'string' ? obj.at : '',
        by: typeof obj.by === 'string' ? obj.by : undefined,
        byEmail: typeof obj.byEmail === 'string' ? obj.byEmail : undefined,
    }
}
const TARGET_TYPES: FeedbackTarget[] = ['lesson', 'section', 'course']

// GET /feedback/admin/inbox
// Flat list of actionable feedback (has comment OR module/course NPS).
// Filters: status, targetType, from (ISO date). Cursor pagination by id.
app.get('/admin/inbox', async (c) => {
    try {
        const user = c.get('user')
        if (!hasAdminAccess(user)) return c.json({ error: 'Forbidden' }, 403)

        const url = new URL(c.req.url)
        const statusParam = url.searchParams.get('status')
        const targetTypeParam = url.searchParams.get('targetType')
        const fromParam = url.searchParams.get('from')
        const cursor = url.searchParams.get('cursor')
        const withCommentOnly = url.searchParams.get('withCommentOnly') === 'true'
        const limitParam = Number(url.searchParams.get('limit'))
        const limit = Number.isFinite(limitParam) && limitParam > 0
            ? Math.min(limitParam, INBOX_MAX_LIMIT)
            : INBOX_DEFAULT_LIMIT

        const status = statusParam === 'new' || (statusParam && REVIEW_STATUSES.includes(statusParam as ReviewStatus))
            ? (statusParam as 'new' | ReviewStatus)
            : null
        const targetType = targetTypeParam && TARGET_TYPES.includes(targetTypeParam as FeedbackTarget)
            ? (targetTypeParam as FeedbackTarget)
            : null
        const from = fromParam ? new Date(fromParam) : null

        // Actionable filter: has comment OR target is section/course.
        // `withCommentOnly` collapses to comment-only — useful when admin wants to
        // skim free-text feedback without bare-NPS noise.
        const reviewFilter: Prisma.FeedbackWhereInput = status === 'new'
            ? { review: { equals: Prisma.DbNull } }
            : status
            ? { review: { path: ['status'], equals: status } }
            : {}

        const where: Prisma.FeedbackWhereInput = {
            student: { tenantId: user.tenantId },
            ...(withCommentOnly
                ? { comment: { not: null } }
                : { OR: [{ comment: { not: null } }, { targetType: { in: ['section', 'course'] } }] }),
            ...reviewFilter,
            ...(targetType ? { targetType } : {}),
            ...(from && !Number.isNaN(from.getTime()) ? { createdAt: { gte: from } } : {}),
        }

        const records = await prisma.feedback.findMany({
            where,
            include: {
                student: { select: { id: true, firstName: true, lastName: true, email: true, tenantId: true } },
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: limit + 1,
            ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        })

        const hasMore = records.length > limit
        const page = hasMore ? records.slice(0, limit) : records
        const nextCursor = hasMore ? page[page.length - 1]!.id : null

        // Resolve target titles in bulk per type.
        const lessonIds = page.filter((r) => r.targetType === 'lesson').map((r) => r.targetId)
        const sectionIds = page.filter((r) => r.targetType === 'section').map((r) => r.targetId)
        const courseIds = page.filter((r) => r.targetType === 'course').map((r) => r.targetId)

        const [lessons, sections, courses] = await Promise.all([
            lessonIds.length
                ? prisma.lesson.findMany({
                      where: { id: { in: lessonIds } },
                      select: {
                          id: true,
                          title: true,
                          section: { select: { title: true, course: { select: { title: true } } } },
                      },
                  })
                : [],
            sectionIds.length
                ? prisma.section.findMany({
                      where: { id: { in: sectionIds } },
                      select: { id: true, title: true, course: { select: { title: true } } },
                  })
                : [],
            courseIds.length
                ? prisma.course.findMany({
                      where: { id: { in: courseIds } },
                      select: { id: true, title: true },
                  })
                : [],
        ])

        const lessonById = new Map(lessons.map((l) => [l.id, l]))
        const sectionById = new Map(sections.map((s) => [s.id, s]))
        const courseById = new Map(courses.map((c) => [c.id, c]))

        const items = page.map((r) => {
            let lessonTitle: string | null = null
            let sectionTitle: string | null = null
            let courseTitle: string | null = null
            if (r.targetType === 'lesson') {
                const l = lessonById.get(r.targetId)
                lessonTitle = l?.title ?? null
                sectionTitle = l?.section?.title ?? null
                courseTitle = l?.section?.course?.title ?? null
            } else if (r.targetType === 'section') {
                const s = sectionById.get(r.targetId)
                sectionTitle = s?.title ?? null
                courseTitle = s?.course?.title ?? null
            } else {
                const co = courseById.get(r.targetId)
                courseTitle = co?.title ?? null
            }

            const studentName = [r.student.firstName, r.student.lastName].filter(Boolean).join(' ') || null
            const review = parseReview(r.review)
            // "Updated after review" badge: student edited their feedback after a reviewer touched it.
            const reviewedAtMs = review?.at ? Date.parse(review.at) : NaN
            const updatedAfterReview = !Number.isNaN(reviewedAtMs) && r.updatedAt.getTime() > reviewedAtMs

            return {
                id: r.id,
                targetType: r.targetType,
                targetId: r.targetId,
                lessonTitle,
                sectionTitle,
                courseTitle,
                reaction: r.reaction,
                nps: r.nps,
                tags: r.tags,
                comment: r.comment,
                review,
                student: {
                    id: r.student.id,
                    email: r.student.email,
                    name: studentName,
                },
                createdAt: r.createdAt.toISOString(),
                updatedAt: r.updatedAt.toISOString(),
                updatedAfterReview,
            }
        })

        return c.json({ items, nextCursor })
    } catch (err) {
        return handleError(c, err)
    }
})

// PATCH /feedback/admin/:id — admin only. Update review state.
// Body: { status: 'new' | ReviewStatus, note?: string | null }
//   status='new' → review=null (clears the review).
app.patch('/admin/:id', async (c) => {
    try {
        const user = c.get('user')
        if (!isAdmin(user)) return c.json({ error: 'Forbidden' }, 403)

        const id = c.req.param('id')
        const body = await c.req.json()

        const id_ = id
        const tenantId = user.tenantId

        const existing = await prisma.feedback.findFirst({
            where: { id: id_, student: { tenantId } },
            select: { id: true, review: true },
        })
        if (!existing) return c.json({ error: 'not found' }, 404)
        const current = parseReview(existing.review)

        // Resolve Staff for stamping (best effort — for byEmail in the json).
        const staff = await prisma.staff.findUnique({
            where: { tenantId_email: { tenantId, email: user.email } },
            select: { id: true, email: true },
        })

        const statusInput = body.status as unknown
        const noteProvided = 'note' in body
        if (typeof statusInput !== 'string' && !noteProvided) {
            return c.json({ error: 'no fields to update' }, 400)
        }

        // Clearing the review.
        if (statusInput === 'new') {
            const updated = await prisma.feedback.update({
                where: { id: id_ },
                data: { review: Prisma.DbNull },
                select: { id: true, review: true },
            })
            return c.json({ feedback: { id: updated.id, review: parseReview(updated.review) } })
        }

        let nextStatus: ReviewStatus
        if (typeof statusInput === 'string') {
            if (!REVIEW_STATUSES.includes(statusInput as ReviewStatus)) {
                return c.json({ error: 'invalid status' }, 400)
            }
            nextStatus = statusInput as ReviewStatus
        } else if (current) {
            // Note-only update — keep the existing status.
            nextStatus = current.status
        } else {
            // Note-only update with no prior review — assume `reviewed` so the row is no longer "new".
            nextStatus = 'reviewed'
        }

        let note: string | null = current?.note ?? null
        if (noteProvided) {
            const raw = body.note
            if (raw !== null && typeof raw !== 'string') {
                return c.json({ error: 'note must be string or null' }, 400)
            }
            note = raw ? raw.slice(0, 5000) : null
        }

        const review: ReviewState = {
            status: nextStatus,
            ...(note ? { note } : {}),
            at: new Date().toISOString(),
            ...(staff ? { by: staff.id, byEmail: staff.email } : {}),
        }

        const updated = await prisma.feedback.update({
            where: { id: id_ },
            data: { review: review as unknown as Prisma.InputJsonValue },
            select: { id: true, review: true },
        })

        return c.json({ feedback: { id: updated.id, review: parseReview(updated.review) } })
    } catch (err) {
        return handleError(c, err)
    }
})

function serialize(f: {
    id: string
    targetType: FeedbackTarget
    targetId: number
    reaction: LessonReaction | null
    nps: number | null
    tags: string[]
    comment: string | null
    createdAt: Date
    updatedAt: Date
}) {
    return {
        id: f.id,
        targetType: f.targetType,
        targetId: f.targetId,
        reaction: f.reaction,
        nps: f.nps,
        tags: f.tags,
        comment: f.comment,
        createdAt: f.createdAt.toISOString(),
        updatedAt: f.updatedAt.toISOString(),
    }
}

export default app
