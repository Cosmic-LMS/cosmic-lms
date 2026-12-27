import { Hono } from 'hono'
import { createMiddleware } from 'hono/factory'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { handleError } from './utils'
import { recordActivity } from './momentum'
import {
  validateBody,
  validateQueryParam,
  SubmitAssignmentSchema,
  ReviewAssignmentSchema,
  SaveReviewDraftSchema,
  ReworkAssignmentSchema,
  EditSubmissionSchema,
  AssignmentStatusSchema,
} from '../../lib/validation'
import { assignmentSubmissionRateLimit } from '../../middleware/rateLimit'
import { Prisma, type AssignmentStatus } from '@prisma/client'
import { notifyHomeworkUpdate, notifyStudentSubmitted, notifyStudentReviewed } from '../../lib/telegram'
import { createNotification } from '../../lib/notifications'

type AuthContext = { Variables: { user: UserContext } }

const app = new Hono<AuthContext>()

// Extract reviewCourseIds from staff metadata
function extractReviewCourseIds(metadata: unknown): number[] | null {
  const meta = (metadata && typeof metadata === 'object' && !Array.isArray(metadata))
    ? metadata as Record<string, unknown>
    : {}
  const ids = meta.reviewCourseIds
  if (!Array.isArray(ids) || ids.length === 0) return null
  return ids as number[]
}

// Returns array of allowed course IDs, or null if no restriction
async function getReviewerCourseFilter(user: UserContext): Promise<number[] | null> {
  if (user.roles.includes('admin')) return null

  const staff = await prisma.staff.findFirst({
    where: { tenantId: user.tenantId, email: user.email },
    select: { metadata: true }
  })

  if (!staff) return null
  return extractReviewCourseIds(staff.metadata)
}

// Middleware to check if homework feature is enabled for tenant
const requireHomeworkEnabled = createMiddleware<AuthContext>(async (c, next) => {
  const user = c.get('user')

  const flag = await prisma.featureFlag.findUnique({
    where: {
      tenantId_key: {
        tenantId: user.tenantId,
        key: 'homework'
      }
    }
  })

  // Default to enabled if flag doesn't exist
  if (flag && !flag.enabled) {
    return c.json({ error: 'Homework feature is disabled for this school' }, 403)
  }

  await next()
})

// Apply homework check to all routes
app.use('*', requireHomeworkEnabled)

// Get assignments for student (their own submissions)
app.get('/student', async (c) => {
    try {
        const user = c.get('user')
        
        // Get student record for this user
        const student = await prisma.student.findFirst({
            where: { 
                tenantId: user.tenantId,
                email: user.email 
            }
        })

        if (!student) {
            return c.json({ assignments: [] })
        }

        const assignments = await prisma.assignment.findMany({
            where: { studentId: student.id },
            orderBy: { submittedAt: 'desc' },
            include: {
                project: {
                    select: {
                        id: true,
                        title: true,
                        passThreshold: true,
                        course: {
                            select: {
                                id: true,
                                title: true
                            }
                        }
                    }
                },
                reviewer: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true
                    }
                },
                // Pre-check conversation, used to restore the AI pre-check chat (and
                // count how many messages the student has left). Current rows keep every
                // turn in `precheckTurns` on a single row; rows written before that
                // change stored one row per turn with `precheckTurns = null`.
                attempts: {
                    where: { kind: 'precheck' },
                    orderBy: { submittedAt: 'asc' },
                    select: { content: true, aiFeedback: true, precheckTurns: true }
                }
            }
        })

        // Keep in sync with MAX_PRECHECK_MESSAGES in the AI package precheck route
        const MAX_PRECHECK_MESSAGES = 3

        // One row carrying every turn (current) or one row per turn (legacy).
        type PrecheckAttempt = { content: string; aiFeedback: string | null; precheckTurns: unknown }
        const precheckTurns = (attempts: PrecheckAttempt[]) => {
            const stored = attempts[0]?.precheckTurns as Array<{ content: string; aiFeedback: string | null }> | null | undefined
            return stored ?? attempts.map(att => ({ content: att.content, aiFeedback: att.aiFeedback }))
        }

        const formattedAssignments = assignments.map(a => ({
            id: a.id,
            projectId: a.projectId,
            projectTitle: a.project.title,
            courseId: a.project.course.id,
            courseTitle: a.project.course.title,
            status: a.status,
            score: a.score,
            passThreshold: a.project.passThreshold,
            reviewerName: a.reviewer
                ? `${a.reviewer.firstName || ''} ${a.reviewer.lastName || ''}`.trim() || a.reviewer.email
                : null,
            submittedAt: a.submittedAt,
            reviewedAt: a.reviewedAt,
            // Include content & AI feedback for prechecked assignments (restore chat state)
            ...(a.status === 'prechecked' && {
                content: a.content,
                aiFeedback: a.aiFeedback,
                // Full pre-check conversation + how many messages are still allowed.
                precheckMessages: precheckTurns(a.attempts),
                precheckRemaining: Math.max(0, MAX_PRECHECK_MESSAGES - precheckTurns(a.attempts).length),
            }),
        }))

        return c.json({ assignments: formattedAssignments })
    } catch (error) {
        return handleError(c, error)
    }
})

// Get courses that have assignments (for reviewer filter dropdown)
app.get('/reviewer/courses', async (c) => {
    try {
        const user = c.get('user')

        if (!user.roles.includes('teacher') && !user.roles.includes('admin')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const allowedCourseIds = await getReviewerCourseFilter(user)

        const courses = await prisma.course.findMany({
            where: {
                tenantId: user.tenantId,
                ...(allowedCourseIds && { id: { in: allowedCourseIds } }),
                projects: {
                    some: {
                        assignments: {
                            some: {}
                        }
                    }
                }
            },
            select: {
                id: true,
                title: true
            },
            orderBy: { title: 'asc' }
        })

        return c.json({ courses })
    } catch (error) {
        return handleError(c, error)
    }
})

// Get assignments for reviewer (all pending assignments)
app.get('/reviewer', async (c) => {
    try {
        const user = c.get('user')

        if (!user.roles.includes('teacher') && !user.roles.includes('admin')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        // Validate status filter with allowed values
        const statusFilter = validateQueryParam(
            c,
            'status',
            ['waiting', 'on_review', 'rework', 'passed', 'failed'] as const
        )

        // Course filter
        const courseIdParam = c.req.query('courseId')
        const courseId = courseIdParam ? parseInt(courseIdParam, 10) : undefined

        const allowedCourseIds = await getReviewerCourseFilter(user)

        // Resolve this reviewer's staff id so we can hide work already taken by
        // another reviewer (admins see everything).
        const isAdmin = user.roles.includes('admin')
        let myStaffId: string | null = null
        if (!isAdmin) {
            const staff = await prisma.staff.findFirst({
                where: { tenantId: user.tenantId, email: user.email },
                select: { id: true },
            })
            myStaffId = staff?.id ?? null
        }

        // If reviewer has course restrictions and requests a specific course not in their list, deny
        if (allowedCourseIds && courseId && !allowedCourseIds.includes(courseId)) {
            return c.json({ assignments: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } })
        }

        // Pagination parameters
        const page = Math.max(1, parseInt(c.req.query('page') || '1', 10))
        const limit = Math.min(100, Math.max(1, parseInt(c.req.query('limit') || '20', 10)))
        const skip = (page - 1) * limit

        // Determine effective course filter: specific courseId takes priority, then reviewer restriction
        const effectiveCourseFilter = courseId
            ? { id: courseId }
            : (allowedCourseIds ? { id: { in: allowedCourseIds } } : {})

        const whereClause: Prisma.AssignmentWhereInput = {
            project: {
                course: {
                    tenantId: user.tenantId,
                    ...effectiveCourseFilter
                }
            },
            ...(statusFilter && { status: statusFilter as AssignmentStatus }),
            // Reviewers don't see work currently being reviewed by someone else.
            ...(!isAdmin && myStaffId
                ? { NOT: { status: 'on_review' as AssignmentStatus, reviewerId: { not: myStaffId } } }
                : {})
        }

        // Get total count and assignments in parallel
        const [total, assignments] = await Promise.all([
            prisma.assignment.count({ where: whereClause }),
            prisma.assignment.findMany({
                where: whereClause,
                orderBy: { submittedAt: 'desc' },
                skip,
                take: limit,
                include: {
                    student: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            email: true
                        }
                    },
                    project: {
                        select: {
                            id: true,
                            title: true,
                            passThreshold: true,
                            course: {
                                select: {
                                    id: true,
                                    title: true
                                }
                            }
                        }
                    },
                    reviewer: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            email: true
                        }
                    },
                    // Presence only — the draft body is fetched per assignment.
                    reviewDrafts: {
                        take: 1,
                        select: { authorId: true }
                    },
                    attempts: {
                        where: { kind: 'submission' },
                        orderBy: { submittedAt: 'desc' },
                        select: {
                            submittedAt: true
                        }
                    }
                }
            })
        ])

        const formattedAssignments = assignments.map(a => ({
            id: a.id,
            studentId: a.studentId,
            studentName: `${a.student.firstName || ''} ${a.student.lastName || ''}`.trim() || a.student.email,
            studentEmail: a.student.email,
            projectId: a.projectId,
            projectTitle: a.project.title,
            courseId: a.project.course.id,
            courseTitle: a.project.course.title,
            status: a.status,
            score: a.score,
            passThreshold: a.project.passThreshold,
            reviewerId: a.reviewerId,
            reviewerName: a.reviewer
                ? `${a.reviewer.firstName || ''} ${a.reviewer.lastName || ''}`.trim() || a.reviewer.email
                : null,
            submittedAt: a.submittedAt,
            reviewedAt: a.reviewedAt,
            lastAttemptAt: a.attempts[0]?.submittedAt || a.submittedAt,
            attemptCount: a.attempts.length || 1,
            // Queue badge only — the draft body itself is fetched per assignment.
            hasDraft: a.reviewDrafts.length > 0
        }))

        return c.json({
            assignments: formattedAssignments,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        })
    } catch (error) {
        return handleError(c, error)
    }
})

// Get single assignment details
app.get('/:assignmentId', async (c) => {
    try {
        const user = c.get('user')
        const assignmentId = c.req.param('assignmentId')

        const assignment = await prisma.assignment.findUnique({
            where: { id: assignmentId },
            include: {
                student: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true
                    }
                },
                project: {
                    select: {
                        id: true,
                        title: true,
                        description: true,
                        criterias: true,
                        passThreshold: true,
                        maxAttempts: true,
                        course: {
                            select: {
                                id: true,
                                title: true,
                                tenantId: true
                            }
                        }
                    }
                },
                reviewer: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true
                    }
                },
                attempts: {
                    orderBy: { submittedAt: 'desc' }
                }
            }
        })

        if (!assignment || assignment.project.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Assignment not found' }, 404)
        }

        // Check access: student can only see their own, reviewer/admin can see all
        const isOwner = await prisma.student.findFirst({
            where: { 
                id: assignment.studentId,
                email: user.email 
            }
        })

        const isReviewer = user.roles.includes('teacher') || user.roles.includes('admin')

        if (!isOwner && !isReviewer) {
            return c.json({ error: 'Access denied' }, 403)
        }

        // Check reviewer course restrictions
        if (isReviewer && !isOwner) {
            const allowedCourseIds = await getReviewerCourseFilter(user)
            if (allowedCourseIds && !allowedCourseIds.includes(assignment.project.course.id)) {
                return c.json({ error: 'Access denied' }, 403)
            }
        }

        // The reviewer's own unsent review, if any.
        const myDraft = isReviewer
            ? await prisma.reviewDraft.findFirst({
                where: { assignmentId, author: { tenantId: user.tenantId, email: user.email } },
                select: { score: true, comment: true, criterias: true, updatedAt: true, authorId: true }
            })
            : null

        return c.json({
            assignment: {
                ...assignment,
                studentName: `${assignment.student.firstName || ''} ${assignment.student.lastName || ''}`.trim() || assignment.student.email,
                studentEmail: assignment.student.email,
                projectTitle: assignment.project.title,
                projectDescription: assignment.project.description,
                projectCriterias: assignment.project.criterias,
                passThreshold: assignment.project.passThreshold,
                // Effective attempt limit = project default + per-student bonus
                maxAttempts: assignment.project.maxAttempts + assignment.extraAttempts,
                courseId: assignment.project.course.id,
                courseTitle: assignment.project.course.title,
                reviewerName: assignment.reviewer
                    ? `${assignment.reviewer.firstName || ''} ${assignment.reviewer.lastName || ''}`.trim() || assignment.reviewer.email
                    : null,
                // Drafts live in their own table, so nothing above can leak one.
                // Mixed in by hand, for reviewers only, and only their own.
                ...(isReviewer && myDraft ? { draft: myDraft } : {})
            }
        })
    } catch (error) {
        return handleError(c, error)
    }
})

// Submit new assignment (student)
app.post('/', assignmentSubmissionRateLimit, async (c) => {
    try {
        const user = c.get('user')

        // Validate request body with Zod
        const validation = await validateBody(c, SubmitAssignmentSchema)
        if (!validation.success) {
            return validation.response
        }

        const { projectId, content, aiFeedback } = validation.data

        // Get student record
        const student = await prisma.student.findFirst({
            where: { 
                tenantId: user.tenantId,
                email: user.email 
            }
        })

        if (!student) {
            return c.json({ error: 'Student not found' }, 404)
        }

        // Verify project exists and belongs to tenant
        const project = await prisma.project.findUnique({
            where: { id: projectId },
            include: { course: { select: { id: true, tenantId: true, title: true } } }
        })

        if (!project || project.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Project not found' }, 404)
        }

        // Verify student is enrolled in the course
        const enrollment = await prisma.enrollment.findUnique({
            where: {
                studentId_courseId: {
                    studentId: student.id,
                    courseId: project.course.id
                }
            }
        })

        if (!enrollment || !['active', 'completed'].includes(enrollment.status)) {
            return c.json({ error: 'You are not enrolled in this course' }, 403)
        }

        // Check if student already has an assignment for this project
        const existingAssignment = await prisma.assignment.findFirst({
            where: {
                studentId: student.id,
                projectId: projectId
            }
        })

        if (existingAssignment && existingAssignment.status !== 'prechecked') {
            return c.json({ error: 'You already submitted work for this project' }, 400)
        }

        let assignment
        if (existingAssignment && existingAssignment.status === 'prechecked') {
            // Promote prechecked assignment to waiting
            assignment = await prisma.assignment.update({
                where: { id: existingAssignment.id },
                data: {
                    content,
                    aiFeedback: aiFeedback || existingAssignment.aiFeedback || null,
                    status: 'waiting',
                    submittedAt: new Date(),
                }
            })
        } else {
            // Create new assignment
            assignment = await prisma.assignment.create({
                data: {
                    studentId: student.id,
                    projectId,
                    content,
                    aiFeedback: aiFeedback || null,
                    status: 'waiting'
                }
            })
        }

        // Create initial attempt
        await prisma.attempt.create({
            data: {
                assignmentId: assignment.id,
                content,
                aiFeedback: aiFeedback || null,
                kind: 'submission',
            }
        })

        // Notify reviewers via Telegram (fire and forget)
        const studentName = `${student.firstName || ''} ${student.lastName || ''}`.trim()
        notifyHomeworkUpdate(user.tenantId, {
            studentName,
            studentEmail: student.email,
            projectTitle: project.title,
            courseTitle: project.course.title,
            courseId: project.course.id,
            assignmentId: assignment.id,
            event: { type: 'submitted' },
        }).catch(err => console.error('Telegram notification error:', err))

        // Notify student via Telegram (fire and forget)
        notifyStudentSubmitted(user.tenantId, student.id, {
            projectTitle: project.title,
            courseTitle: project.course.title,
            isRework: false,
        }).catch(err => console.error('Telegram student notification error:', err))

        // Record momentum for assignment submission (fire-and-forget)
        recordActivity(student.id, 'assignment_submitted').catch(err => {
            console.error('[momentum] Failed to record assignment submission:', err)
        })

        return c.json({ assignment }, 201)
    } catch (error) {
        return handleError(c, error)
    }
})

// Take assignment for review (reviewer)
app.post('/:assignmentId/take', async (c) => {
    try {
        const user = c.get('user')
        const assignmentId = c.req.param('assignmentId')

        if (!user.roles.includes('teacher') && !user.roles.includes('admin')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        // Get staff record for reviewer
        const staff = await prisma.staff.findFirst({
            where: { 
                tenantId: user.tenantId,
                email: user.email 
            }
        })

        if (!staff) {
            return c.json({ error: 'Staff not found' }, 404)
        }

        const assignment = await prisma.assignment.findUnique({
            where: { id: assignmentId },
            include: { project: { include: { course: true } } }
        })

        if (!assignment || assignment.project.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Assignment not found' }, 404)
        }

        // Check reviewer course restrictions (reuse already-loaded staff)
        if (!user.roles.includes('admin')) {
            const allowedCourseIds = extractReviewCourseIds(staff.metadata)
            if (allowedCourseIds && !allowedCourseIds.includes(assignment.project.course.id)) {
                return c.json({ error: 'Access denied' }, 403)
            }
        }

        // Guard: only a freshly-submitted (`waiting`) assignment can be taken.
        // Prevents two reviewers colliding, and prevents re-opening an
        // already-reviewed assignment (which would wipe its reviewed state and
        // resurface it as "new" in the queue).
        if (assignment.status === 'on_review') {
            if (assignment.reviewerId && assignment.reviewerId !== staff.id) {
                return c.json({ error: 'Assignment is already being reviewed by another reviewer' }, 409)
            }
            // Already taken by this reviewer — idempotent.
            return c.json({ assignment })
        }
        if (assignment.status !== 'waiting') {
            return c.json({ error: 'Assignment is not available to take (already reviewed or not submitted)' }, 409)
        }

        // Update assignment
        const updated = await prisma.assignment.update({
            where: { id: assignmentId },
            data: {
                reviewerId: staff.id,
                status: 'on_review'
            }
        })

        // Notify reviewers via Telegram — edit existing message (fire and forget)
        const student = await prisma.student.findUnique({
            where: { id: assignment.studentId },
            select: { firstName: true, lastName: true, email: true }
        })
        if (student) {
            const reviewerName = `${staff.firstName || ''} ${staff.lastName || ''}`.trim() || staff.email
            const studentName = `${student.firstName || ''} ${student.lastName || ''}`.trim()
            const staffMeta = (staff.metadata && typeof staff.metadata === 'object' && !Array.isArray(staff.metadata))
                ? staff.metadata as Record<string, unknown>
                : {}
            const reviewerUsername = typeof staffMeta.telegramUsername === 'string' ? staffMeta.telegramUsername : undefined
            notifyHomeworkUpdate(user.tenantId, {
                studentName,
                studentEmail: student.email,
                projectTitle: assignment.project.title,
                courseTitle: assignment.project.course.title,
                courseId: assignment.project.course.id,
                assignmentId,
                event: { type: 'taken', takenBy: reviewerName, takenByUsername: reviewerUsername },
            }).catch(err => console.error('Telegram taken notification error:', err))
        }

        return c.json({ assignment: updated })
    } catch (error) {
        return handleError(c, error)
    }
})

// Load the assignment for a reviewer action, enforcing role, tenant and the
// per-reviewer course restriction. Returns either the assignment or the
// response to send back.
async function loadForReviewer(c: any, assignmentId: string) {
    const user = c.get('user') as UserContext

    if (!user.roles.includes('teacher') && !user.roles.includes('admin')) {
        return { error: c.json({ error: 'Forbidden' }, 403) }
    }

    const assignment = await prisma.assignment.findUnique({
        where: { id: assignmentId },
        include: { project: { include: { course: true } } }
    })

    if (!assignment || assignment.project.course.tenantId !== user.tenantId) {
        return { error: c.json({ error: 'Assignment not found' }, 404) }
    }

    const allowedCourseIds = await getReviewerCourseFilter(user)
    if (allowedCourseIds && !allowedCourseIds.includes(assignment.project.course.id)) {
        return { error: c.json({ error: 'Access denied' }, 403) }
    }

    const staff = await prisma.staff.findFirst({
        where: { tenantId: user.tenantId, email: user.email },
        select: { id: true }
    })

    return { assignment, staffId: staff?.id ?? null }
}

// Save an unsent review (reviewer). Independent of assignment status: a draft
// can be prepared before the work is taken, and survives re-login and machine
// switches (unlike the localStorage mirror on the client). Stored per
// (assignment, reviewer) so two reviewers never overwrite each other.
app.put('/:assignmentId/draft', async (c) => {
    try {
        const assignmentId = c.req.param('assignmentId')

        const validation = await validateBody(c, SaveReviewDraftSchema)
        if (!validation.success) {
            return validation.response
        }
        const { score, comment, criterias } = validation.data

        const loaded = await loadForReviewer(c, assignmentId)
        if ('error' in loaded) return loaded.error
        if (!loaded.staffId) {
            return c.json({ error: 'Staff not found' }, 404)
        }

        // A finished review is not a draft target — the reviewer would be
        // editing something the student has already seen.
        if (loaded.assignment.status === 'passed' || loaded.assignment.status === 'failed') {
            return c.json({ error: 'Assignment is already reviewed' }, 409)
        }

        const data = {
            score: score ?? null,
            comment: comment ?? null,
            criterias: criterias ? (criterias as unknown as Prisma.InputJsonValue) : Prisma.DbNull
        }

        const draft = await prisma.reviewDraft.upsert({
            where: { assignmentId_authorId: { assignmentId, authorId: loaded.staffId } },
            create: { assignmentId, authorId: loaded.staffId, ...data },
            update: data
        })

        return c.json({ draft })
    } catch (error) {
        return handleError(c, error)
    }
})

// Discard the unsent review (reviewer)
app.delete('/:assignmentId/draft', async (c) => {
    try {
        const assignmentId = c.req.param('assignmentId')

        const loaded = await loadForReviewer(c, assignmentId)
        if ('error' in loaded) return loaded.error
        if (!loaded.staffId) {
            return c.json({ error: 'Staff not found' }, 404)
        }

        // deleteMany: discarding a draft that is already gone is not an error.
        await prisma.reviewDraft.deleteMany({
            where: { assignmentId, authorId: loaded.staffId }
        })

        return c.json({ success: true })
    } catch (error) {
        return handleError(c, error)
    }
})

// Review assignment (reviewer) - set score with slider and criterias
app.post('/:assignmentId/review', async (c) => {
    try {
        const user = c.get('user')
        const assignmentId = c.req.param('assignmentId')

        if (!user.roles.includes('teacher') && !user.roles.includes('admin')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        // Validate request body with Zod
        const validation = await validateBody(c, ReviewAssignmentSchema)
        if (!validation.success) {
            return validation.response
        }

        const { score, comment, criterias, preserveAttempt } = validation.data

        const assignment = await prisma.assignment.findUnique({
            where: { id: assignmentId },
            include: { 
                project: { 
                    include: { course: true } 
                },
                attempts: {
                    where: { kind: 'submission' },
                    orderBy: { submittedAt: 'desc' },
                    take: 1
                }
            }
        })

        if (!assignment || assignment.project.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Assignment not found' }, 404)
        }

        // Check reviewer course restrictions
        const allowedCourseIds = await getReviewerCourseFilter(user)
        if (allowedCourseIds && !allowedCourseIds.includes(assignment.project.course.id)) {
            return c.json({ error: 'Access denied' }, 403)
        }

        // A work that nobody took is still editable by the student, so grading it
        // would race with an edit. Reviewing a submission — including a rework —
        // always goes through `take` first (waiting → on_review).
        if (assignment.status === 'waiting' || assignment.status === 'prechecked') {
            return c.json({ error: 'Take the assignment for review before grading it' }, 409)
        }

        // Determine status based on score and threshold
        const passThreshold = assignment.project.passThreshold
        // Effective attempt limit = project default + per-student bonus
        const maxAttempts = assignment.project.maxAttempts + assignment.extraAttempts
        let attemptCount = await prisma.attempt.count({
            where: { assignmentId, kind: 'submission' }
        })

        // If preserveAttempt is true (all criterias blocked - no access),
        // delete the last attempt so it doesn't count against the student
        if (preserveAttempt && assignment.attempts[0]) {
            await prisma.attempt.delete({
                where: { id: assignment.attempts[0].id }
            })
            attemptCount = Math.max(0, attemptCount - 1)
        }

        // Check if this was an "improvement" attempt (was already passed)
        const wasAlreadyPassed = assignment.status === 'passed'

        let newStatus: 'passed' | 'rework' | 'failed'
        if (score >= passThreshold) {
            newStatus = 'passed'
        } else if (wasAlreadyPassed) {
            // If was already passed and trying to improve, keep passed status
            // (don't downgrade to rework/failed)
            newStatus = 'passed'
        } else if (attemptCount >= maxAttempts && !preserveAttempt) {
            // After the last allowed attempt, if still below threshold, mark as failed
            // But not if preserveAttempt - give them another chance
            newStatus = 'failed'
        } else {
            newStatus = 'rework'
        }

        // For improvement attempts, only update score if it's higher
        const finalScore = wasAlreadyPassed && score < (assignment.score || 0) 
            ? assignment.score 
            : score

        // Update assignment
        const updated = await prisma.assignment.update({
            where: { id: assignmentId },
            data: {
                score: finalScore,
                criterias: criterias || undefined,
                reviewerComment: comment,
                status: newStatus,
                reviewedAt: new Date(),
                // The review has been sent — every draft on this work is spent.
                reviewDrafts: { deleteMany: {} }
            }
        })

        // Update latest attempt with review info (if not deleted due to preserveAttempt)
        if (assignment.attempts[0] && !preserveAttempt) {
            await prisma.attempt.update({
                where: { id: assignment.attempts[0].id },
                data: {
                    score,
                    criterias: criterias || undefined,
                    reviewerComment: comment,
                    reviewedAt: new Date()
                }
            })
        }

        // Notify student via Telegram (fire and forget)
        notifyStudentReviewed(user.tenantId, assignment.studentId, {
            projectTitle: assignment.project.title,
            courseTitle: assignment.project.course.title,
            status: newStatus,
            score: finalScore,
            assignmentId,
        }).catch(err => console.error('Telegram student review notification error:', err))

        // Update reviewer message with review result (fire and forget)
        const studentRecord = await prisma.student.findUnique({
            where: { id: assignment.studentId },
            select: { email: true, firstName: true, lastName: true },
        })
        if (studentRecord) {
            const studentName = `${studentRecord.firstName || ''} ${studentRecord.lastName || ''}`.trim()
            notifyHomeworkUpdate(user.tenantId, {
                studentName,
                studentEmail: studentRecord.email,
                projectTitle: assignment.project.title,
                courseTitle: assignment.project.course.title,
                courseId: assignment.project.course.id,
                assignmentId,
                event: { type: 'reviewed', reviewResult: newStatus, reviewScore: finalScore, preserved: preserveAttempt || false },
            }).catch(err => console.error('Telegram review update error:', err))
        }
        if (studentRecord) {
            const typeMap = { passed: 'homework_passed', rework: 'homework_rework', failed: 'homework_failed' } as const
            createNotification({
                tenantId: user.tenantId,
                userEmail: studentRecord.email,
                type: typeMap[newStatus],
                titleKey: `notifications.homework.${newStatus}Title`,
                messageKey: `notifications.homework.${newStatus}Message`,
                data: {
                    projectTitle: assignment.project.title,
                    courseTitle: assignment.project.course.title,
                    score: finalScore,
                },
                link: '/homework',
                icon: newStatus === 'passed' ? 'check' : newStatus === 'rework' ? 'alert' : 'x',
            }).catch(err => console.error('Failed to create notification:', err))
        }

        return c.json({ assignment: updated })
    } catch (error) {
        return handleError(c, error)
    }
})

// Submit rework (student)
app.post('/:assignmentId/rework', assignmentSubmissionRateLimit, async (c) => {
    try {
        const user = c.get('user')
        const assignmentId = c.req.param('assignmentId')
        if (!assignmentId) {
            return c.json({ error: 'Missing assignmentId' }, 400)
        }

        // Validate request body with Zod
        const validation = await validateBody(c, ReworkAssignmentSchema)
        if (!validation.success) {
            return validation.response
        }

        const { content, aiFeedback } = validation.data

        // Get student record
        const student = await prisma.student.findFirst({
            where: {
                tenantId: user.tenantId,
                email: user.email
            }
        })

        if (!student) {
            return c.json({ error: 'Student not found' }, 404)
        }

        const assignment = await prisma.assignment.findUnique({
            where: { id: assignmentId },
            include: { project: { include: { course: true } } }
        })

        if (!assignment || assignment.project.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Assignment not found' }, 404)
        }

        // Check ownership
        if (assignment.studentId !== student.id) {
            return c.json({ error: 'Access denied' }, 403)
        }

        // Count current attempts (precheck snapshots don't count toward the limit)
        const attemptCount = await prisma.attempt.count({
            where: { assignmentId, kind: 'submission' }
        })

        // Effective attempt limit = project default + per-student bonus
        const maxAttempts = assignment.project.maxAttempts + assignment.extraAttempts

        // Check status allows rework
        // Allow rework if:
        // 1. Status is 'rework' (not passed threshold) AND attempts left
        // 2. Status is 'passed' but score < 100 AND attempts left (can improve to max)
        const hasAttemptsLeft = attemptCount < maxAttempts
        const canImprove = assignment.status === 'passed' && (assignment.score || 0) < 100 && hasAttemptsLeft
        const canRework = assignment.status === 'rework' && hasAttemptsLeft

        if (!canRework && !canImprove) {
            if (!hasAttemptsLeft) {
                return c.json({ error: `Maximum attempts reached (${maxAttempts})` }, 400)
            }
            return c.json({ error: 'Assignment is not in rework status' }, 400)
        }

        // Create new attempt
        await prisma.attempt.create({
            data: {
                assignmentId,
                content,
                aiFeedback: aiFeedback || null,
                kind: 'submission',
            }
        })

        // Update assignment - keep reviewer assigned for continuity
        const updated = await prisma.assignment.update({
            where: { id: assignmentId },
            data: {
                content,
                aiFeedback: aiFeedback || null,
                status: 'waiting',
                // reviewerId is NOT reset - same reviewer handles all reworks
                // Any draft was written against the previous attempt — drop it
                // so nobody sends a review of code that no longer exists.
                reviewDrafts: { deleteMany: {} }
            }
        })

        // Notify reviewers via Telegram — update message with rework (fire and forget)
        {
            const studentName = `${student.firstName || ''} ${student.lastName || ''}`.trim()
            notifyHomeworkUpdate(user.tenantId, {
                studentName,
                studentEmail: student.email,
                projectTitle: assignment.project.title,
                courseTitle: assignment.project.course.title,
                courseId: assignment.project.course.id,
                assignmentId,
                event: { type: 'rework' },
            }).catch(err => console.error('Telegram rework notification error:', err))
        }

        // Notify student via Telegram (fire and forget)
        notifyStudentSubmitted(user.tenantId, student.id, {
            projectTitle: assignment.project.title,
            courseTitle: assignment.project.course.title,
            isRework: true,
        }).catch(err => console.error('Telegram student rework notification error:', err))

        // Record momentum for rework submission (fire-and-forget)
        recordActivity(student.id, 'assignment_rework').catch(err => {
            console.error('[momentum] Failed to record rework:', err)
        })

        return c.json({ assignment: updated })
    } catch (error) {
        return handleError(c, error)
    }
})

// Edit an already-submitted work (student) — only while nobody reviews it yet.
// Fixes the common "sent the wrong link / plain text instead of a link" case
// without burning an attempt: the latest submission attempt is rewritten in
// place, no new attempt is created.
app.patch('/:assignmentId/submission', assignmentSubmissionRateLimit, async (c) => {
    try {
        const user = c.get('user')
        const assignmentId = c.req.param('assignmentId')
        if (!assignmentId) {
            return c.json({ error: 'Missing assignmentId' }, 400)
        }

        const validation = await validateBody(c, EditSubmissionSchema)
        if (!validation.success) {
            return validation.response
        }

        const { content } = validation.data

        const student = await prisma.student.findFirst({
            where: {
                tenantId: user.tenantId,
                email: user.email
            }
        })

        if (!student) {
            return c.json({ error: 'Student not found' }, 404)
        }

        const assignment = await prisma.assignment.findUnique({
            where: { id: assignmentId },
            include: { project: { include: { course: true } } }
        })

        if (!assignment || assignment.project.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Assignment not found' }, 404)
        }

        if (assignment.studentId !== student.id) {
            return c.json({ error: 'Access denied' }, 403)
        }

        const submittedAt = new Date()

        // Status guard is part of the write so a reviewer taking the work at the
        // same moment always wins — the edit then affects 0 rows.
        const { count } = await prisma.assignment.updateMany({
            where: { id: assignmentId, status: 'waiting' },
            data: { content, submittedAt }
        })

        if (count === 0) {
            return c.json({ error: 'Submission can no longer be edited — it is already being reviewed' }, 409)
        }

        // Rewrite the latest submission attempt so reviewer history and the
        // student's attempt list show the corrected work, not the old one.
        const latestAttempt = await prisma.attempt.findFirst({
            where: { assignmentId, kind: 'submission' },
            orderBy: { submittedAt: 'desc' },
            select: { id: true }
        })

        if (latestAttempt) {
            await prisma.attempt.update({
                where: { id: latestAttempt.id },
                data: { content, submittedAt }
            })
        }

        // Refresh the reviewer's Telegram message (fire and forget)
        const studentName = `${student.firstName || ''} ${student.lastName || ''}`.trim()
        notifyHomeworkUpdate(user.tenantId, {
            studentName,
            studentEmail: student.email,
            projectTitle: assignment.project.title,
            courseTitle: assignment.project.course.title,
            courseId: assignment.project.course.id,
            assignmentId,
            event: { type: 'edited' },
        }).catch(err => console.error('Telegram edit notification error:', err))

        const updated = await prisma.assignment.findUnique({ where: { id: assignmentId } })

        return c.json({ assignment: updated })
    } catch (error) {
        return handleError(c, error)
    }
})

// Submit reviewer feedback on AI pre-check (reviewer/admin)
app.post('/:assignmentId/ai-feedback', async (c) => {
    try {
        const user = c.get('user')
        const assignmentId = c.req.param('assignmentId')

        if (!user.roles.some((r: string) => r === 'admin' || r === 'teacher' || r === 'reviewer')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const body = await c.req.json<{ feedback: string }>()
        if (!body.feedback?.trim()) {
            return c.json({ error: 'feedback is required' }, 400)
        }

        const assignment = await prisma.assignment.findUnique({
            where: { id: assignmentId },
            select: { aiFeedback: true, project: { select: { course: { select: { tenantId: true } } } } },
        })

        if (!assignment || assignment.project.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Assignment not found' }, 404)
        }

        // Parse existing aiFeedback JSON, add reviewerFeedback
        let parsed: Record<string, any> = {}
        try {
            parsed = JSON.parse(assignment.aiFeedback || '{}')
        } catch {
            parsed = { feedback: assignment.aiFeedback || '' }
        }

        parsed.reviewerFeedback = body.feedback.trim()

        await prisma.assignment.update({
            where: { id: assignmentId },
            data: { aiFeedback: JSON.stringify(parsed) },
        })

        return c.json({ success: true })
    } catch (error) {
        return handleError(c, error)
    }
})

// Delete assignment (admin only)
app.delete('/:assignmentId', async (c) => {
    try {
        const user = c.get('user')
        const assignmentId = c.req.param('assignmentId')

        if (!user.roles.includes('admin')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const assignment = await prisma.assignment.findUnique({
            where: { id: assignmentId },
            include: { project: { include: { course: true } } }
        })

        if (!assignment || assignment.project.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Assignment not found' }, 404)
        }

        // Delete assignment (attempts will be cascade deleted)
        await prisma.assignment.delete({
            where: { id: assignmentId }
        })

        return c.json({ success: true })
    } catch (error) {
        return handleError(c, error)
    }
})

export default app
