import { Hono } from 'hono'
import { z } from 'zod'
import { Prisma, StudentStatus } from '@prisma/client'
import { prisma } from '../../lib/prisma'
import { forgetAccountStatus } from '../../lib/account-status'
import { UserContext } from '../../types/hono'
import { handleError, hasAdminAccess, isAdmin, getDisplayName } from './utils'
import { isApiKeyAuth, getTenantIdFromContext } from '../../middleware/apiKeyAuth'

type AuthContext = { Variables: { user: UserContext; apiKeyAuth?: boolean; tenantId?: string } }

const app = new Hono<AuthContext>()

// ============ ZOD SCHEMAS ============

const BatchEnrollSchema = z.object({
    studentIds: z.array(z.string().uuid()).min(1, 'At least one student required'),
    courseIds: z.array(z.number().int().positive()).min(1, 'At least one course required'),
})

const BatchUnenrollSchema = z.object({
    studentIds: z.array(z.string().uuid()).min(1, 'At least one student required'),
    courseIds: z.array(z.number().int().positive()).min(1, 'At least one course required'),
})

const UpdateStudentSchema = z.object({
    status: z.enum(['active', 'paused', 'archived']),
})

// ============ TYPE DEFINITIONS ============

type StudentSortBy = 'createdAt' | 'name' | 'lastActivity'
type StudentSortOrder = 'asc' | 'desc'
type StudentActivityStatus = 'active' | 'slowing' | 'inactive'

// GET /curriculum/students - List all students with pagination and filters
app.get('/', async (c) => {
    try {
        const user = c.get('user')

        if (!hasAdminAccess(user)) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const page = parseInt(c.req.query('page') || '1')
        const limit = Math.min(parseInt(c.req.query('limit') || '20'), 100)
        const search = c.req.query('search')?.trim().toLowerCase()
        const status = c.req.query('status') as string | undefined
        const courseId = c.req.query('courseId') ? parseInt(c.req.query('courseId')!) : undefined
        const sortBy = (c.req.query('sortBy') || 'createdAt') as StudentSortBy
        const sortOrder: StudentSortOrder = c.req.query('sortOrder') === 'asc' ? 'asc' : 'desc'

        const skip = (page - 1) * limit

        // Build where clause with proper Prisma types
        const where: Prisma.StudentWhereInput = {
            tenantId: user.tenantId,
        }

        if (status && ['active', 'paused', 'archived'].includes(status)) {
            where.status = status as StudentStatus
        }

        if (search) {
            where.OR = [
                { email: { contains: search, mode: 'insensitive' } },
                { firstName: { contains: search, mode: 'insensitive' } },
                { lastName: { contains: search, mode: 'insensitive' } },
            ]
        }

        if (courseId) {
            where.enrollments = {
                some: {
                    courseId,
                    status: { in: ['active', 'completed'] }
                }
            }
        }

        // Build orderBy with proper Prisma types
        let orderBy: Prisma.StudentOrderByWithRelationInput | Prisma.StudentOrderByWithRelationInput[] = { createdAt: sortOrder }
        if (sortBy === 'name') {
            orderBy = [{ firstName: sortOrder }, { lastName: sortOrder }]
        }

        // Get total count
        const total = await prisma.student.count({ where })

        // For lastActivity sorting, we need to use raw SQL to sort by aggregated field
        let studentIds: string[] | null = null
        if (sortBy === 'lastActivity') {
            // Build parameterized query to prevent SQL injection
            const params: unknown[] = [user.tenantId]
            const conditions: string[] = [`s.tenant_id = $${params.length}`]

            if (status && ['active', 'paused', 'archived'].includes(status)) {
                params.push(status)
                conditions.push(`s.status = $${params.length}`)
            }

            if (search) {
                const searchPattern = `%${search}%`
                params.push(searchPattern)
                const paramIdx = params.length
                conditions.push(`(LOWER(s.email) LIKE $${paramIdx} OR LOWER(s.first_name) LIKE $${paramIdx} OR LOWER(s.last_name) LIKE $${paramIdx})`)
            }

            if (courseId) {
                params.push(courseId)
                conditions.push(`EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = s.id AND e.course_id = $${params.length} AND e.status IN ('active', 'completed'))`)
            }

            const whereClause = conditions.join(' AND ')
            const orderDirection = sortOrder === 'asc' ? 'ASC NULLS FIRST' : 'DESC NULLS LAST'

            params.push(limit, skip)
            const limitIdx = params.length - 1
            const offsetIdx = params.length

            const rawQuery = `
                SELECT s.id
                FROM students s
                LEFT JOIN (
                    SELECT student_id, MAX(last_accessed) as last_activity
                    FROM student_progress
                    GROUP BY student_id
                ) p ON p.student_id = s.id
                WHERE ${whereClause}
                ORDER BY p.last_activity ${orderDirection}
                LIMIT $${limitIdx} OFFSET $${offsetIdx}
            `

            const result = await prisma.$queryRawUnsafe<{ id: string }[]>(rawQuery, ...params)
            studentIds = result.map(r => r.id)
        }

        // Get students with enrollments data
        const students = await prisma.student.findMany({
            where: studentIds ? { id: { in: studentIds } } : where,
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                status: true,
                createdAt: true,
                enrollments: {
                    where: {
                        status: { in: ['active', 'completed'] }
                    },
                    select: {
                        id: true,
                        status: true,
                        courseId: true,
                    }
                },
                progress: {
                    select: {
                        lastAccessed: true,
                    },
                    orderBy: {
                        lastAccessed: 'desc'
                    },
                    take: 1
                }
            },
            ...(studentIds ? {} : { skip, take: limit, orderBy }),
        })

        // If we used raw SQL for sorting, reorder the results to match
        let orderedStudents = students
        if (studentIds) {
            const studentMap = new Map(students.map(s => [s.id, s]))
            orderedStudents = studentIds.map(id => studentMap.get(id)!).filter(Boolean)
        }

        // Calculate statistics for each student
        const now = new Date()
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

        const studentsWithStats = orderedStudents.map((student) => {
            const completedCoursesCount = student.enrollments.filter(e => e.status === 'completed').length
            const lastActivityAt = student.progress[0]?.lastAccessed || null

            // Calculate activity status based on last activity
            let activityStatus: StudentActivityStatus = 'inactive'
            if (lastActivityAt) {
                if (lastActivityAt >= sevenDaysAgo) {
                    activityStatus = 'active'
                } else if (lastActivityAt >= thirtyDaysAgo) {
                    activityStatus = 'slowing'
                }
            }

            return {
                id: student.id,
                email: student.email,
                firstName: student.firstName,
                lastName: student.lastName,
                status: activityStatus,
                createdAt: student.createdAt.toISOString(),
                enrollmentsCount: student.enrollments.length,
                completedCoursesCount,
                lastActivityAt: lastActivityAt?.toISOString() || null,
            }
        })

        return c.json({
            students: studentsWithStats,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            }
        })
    } catch (error) {
        return handleError(c, error)
    }
})

// GET /curriculum/students/search?q=query - Search students by email or name
app.get('/search', async (c) => {
    try {
        const user = c.get('user')

        if (!hasAdminAccess(user)) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const query = c.req.query('q')?.trim().toLowerCase()

        if (!query || query.length < 2) {
            return c.json({ students: [] })
        }

        const students = await prisma.student.findMany({
            where: {
                tenantId: user.tenantId,
                OR: [
                    { email: { contains: query, mode: 'insensitive' } },
                    { firstName: { contains: query, mode: 'insensitive' } },
                    { lastName: { contains: query, mode: 'insensitive' } },
                ],
            },
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                status: true,
                enrollments: {
                    where: {
                        status: { in: ['active', 'completed'] }
                    },
                    select: {
                        id: true
                    }
                }
            },
            take: 10,
            orderBy: [
                { firstName: 'asc' },
                { lastName: 'asc' },
                { email: 'asc' }
            ]
        })

        const studentsWithCount = students.map(student => ({
            id: student.id,
            email: student.email,
            firstName: student.firstName,
            lastName: student.lastName,
            status: student.status,
            enrollmentsCount: student.enrollments.length
        }))

        return c.json({ students: studentsWithCount })
    } catch (error) {
        return handleError(c, error)
    }
})

// GET /curriculum/students/:studentId - Get detailed student info
app.get('/:studentId', async (c) => {
    try {
        const user = c.get('user')
        const studentId = c.req.param('studentId')

        if (!hasAdminAccess(user)) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const student = await prisma.student.findFirst({
            where: {
                id: studentId,
                tenantId: user.tenantId,
            },
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                status: true,
                createdAt: true,
                avatarUrl: true,
                enrollments: {
                    where: {
                        status: { in: ['active', 'completed'] }
                    },
                    select: {
                        id: true,
                        courseId: true,
                        status: true,
                        startedAt: true,
                        completedAt: true,
                        course: {
                            select: {
                                id: true,
                                title: true,
                                sections: {
                                    select: {
                                        lessons: {
                                            select: { id: true }
                                        }
                                    }
                                }
                            }
                        }
                    },
                    orderBy: {
                        startedAt: 'desc'
                    }
                },
                progress: {
                    select: {
                        id: true,
                        lessonId: true,
                        status: true,
                        lastAccessed: true,
                        completedAt: true,
                        lesson: {
                            select: {
                                id: true,
                                title: true,
                            }
                        }
                    },
                    orderBy: {
                        lastAccessed: 'desc'
                    },
                    take: 20
                },
                assignments: {
                    where: { status: { not: 'prechecked' } },
                    select: {
                        id: true,
                        status: true,
                        score: true,
                        submittedAt: true,
                        reviewedAt: true,
                        reviewerComment: true,
                        project: {
                            select: {
                                id: true,
                                title: true,
                                passThreshold: true,
                                course: {
                                    select: {
                                        id: true,
                                        title: true,
                                    }
                                }
                            }
                        },
                        reviewer: {
                            select: {
                                id: true,
                                firstName: true,
                                lastName: true,
                                email: true,
                            }
                        },
                        attempts: {
                            where: { kind: 'submission' },
                            select: {
                                id: true,
                            }
                        }
                    },
                    orderBy: {
                        submittedAt: 'desc'
                    }
                }
            }
        })

        if (!student) {
            return c.json({ error: 'Student not found' }, 404)
        }

        // Calculate progress for each enrollment
        const completedLessonIds = new Set(
            student.progress
                .filter(p => p.status === 'completed')
                .map(p => p.lessonId)
        )

        const enrollmentsWithProgress = student.enrollments.map(enrollment => {
            // Flatten lessons from all sections
            const allLessons = enrollment.course.sections.flatMap(s => s.lessons)
            const totalLessons = allLessons.length
            const completedLessons = allLessons.filter(
                l => completedLessonIds.has(l.id)
            ).length
            const progress = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0

            return {
                id: enrollment.id,
                courseId: enrollment.courseId,
                courseTitle: enrollment.course.title,
                status: enrollment.status,
                startedAt: enrollment.startedAt?.toISOString() || null,
                completedAt: enrollment.completedAt?.toISOString() || null,
                progress,
                completedLessonsCount: completedLessons,
                totalLessonsCount: totalLessons,
            }
        })

        // Assignments
        const assignments = student.assignments.map(a => ({
            id: a.id,
            status: a.status,
            score: a.score,
            submittedAt: a.submittedAt.toISOString(),
            reviewedAt: a.reviewedAt?.toISOString() || null,
            reviewerComment: a.reviewerComment,
            projectTitle: a.project.title,
            projectPassThreshold: a.project.passThreshold,
            courseTitle: a.project.course.title,
            courseId: a.project.course.id,
            reviewerName: a.reviewer ? getDisplayName(a.reviewer) : null,
            attemptsCount: a.attempts.length,
        }))

        // Recent activity
        const recentActivity = student.progress.slice(0, 10).map(p => ({
            date: (p.lastAccessed || p.completedAt)?.toISOString() || null,
            lessonId: p.lessonId,
            lessonTitle: p.lesson.title,
            action: p.status === 'completed' ? 'completed' : 'accessed',
        }))

        // Calculate stats
        const totalEnrollments = student.enrollments.length
        const activeEnrollments = student.enrollments.filter(e => e.status === 'active').length
        const completedCourses = student.enrollments.filter(e => e.status === 'completed').length
        const totalLessonsCompleted = completedLessonIds.size
        const averageProgress = totalEnrollments > 0
            ? Math.round(enrollmentsWithProgress.reduce((sum, e) => sum + e.progress, 0) / totalEnrollments)
            : 0
        const lastActivityAt = student.progress[0]?.lastAccessed?.toISOString() || null

        return c.json({
            student: {
                id: student.id,
                email: student.email,
                firstName: student.firstName,
                lastName: student.lastName,
                status: student.status,
                createdAt: student.createdAt.toISOString(),
                avatarUrl: student.avatarUrl || null,
                enrollments: enrollmentsWithProgress,
                assignments,
                recentActivity,
                stats: {
                    totalEnrollments,
                    activeEnrollments,
                    completedCourses,
                    totalLessonsCompleted,
                    averageProgress,
                    lastActivityAt,
                }
            }
        })
    } catch (error) {
        return handleError(c, error)
    }
})

// PATCH /curriculum/students/:studentId - Update student status
app.patch('/:studentId', async (c) => {
    try {
        const user = c.get('user')
        const studentId = c.req.param('studentId')

        if (!isAdmin(user)) {
            return c.json({ error: 'Forbidden - admin only' }, 403)
        }

        const body = await c.req.json()
        const parseResult = UpdateStudentSchema.safeParse(body)

        if (!parseResult.success) {
            return c.json({ error: 'Invalid status', details: parseResult.error.flatten() }, 400)
        }

        const { status } = parseResult.data

        const student = await prisma.student.findFirst({
            where: {
                id: studentId,
                tenantId: user.tenantId,
            }
        })

        if (!student) {
            return c.json({ error: 'Student not found' }, 404)
        }

        await prisma.student.update({
            where: { id: studentId },
            data: { status }
        })
        forgetAccountStatus(studentId, 'student')

        return c.json({ success: true })
    } catch (error) {
        return handleError(c, error)
    }
})

// POST /curriculum/students/batch/enroll - Batch enroll students to courses
app.post('/batch/enroll', async (c) => {
    try {
        const user = c.get('user')

        if (!hasAdminAccess(user)) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const body = await c.req.json()
        const parseResult = BatchEnrollSchema.safeParse(body)

        if (!parseResult.success) {
            return c.json({
                error: 'Invalid request body',
                details: parseResult.error.flatten()
            }, 400)
        }

        const { studentIds, courseIds } = parseResult.data

        // Verify all students belong to the tenant
        const students = await prisma.student.findMany({
            where: {
                id: { in: studentIds },
                tenantId: user.tenantId,
            },
            select: { id: true }
        })

        const validStudentIds = new Set(students.map(s => s.id))
        const invalidStudentIds = studentIds.filter((id: string) => !validStudentIds.has(id))

        if (invalidStudentIds.length > 0) {
            return c.json({ error: `Invalid student IDs: ${invalidStudentIds.join(', ')}` }, 400)
        }

        // Verify all courses belong to the tenant
        const courses = await prisma.course.findMany({
            where: {
                id: { in: courseIds },
                tenantId: user.tenantId,
            },
            select: { id: true }
        })

        const validCourseIds = new Set(courses.map(c => c.id))
        const invalidCourseIds = courseIds.filter((id: number) => !validCourseIds.has(id))

        if (invalidCourseIds.length > 0) {
            return c.json({ error: `Invalid course IDs: ${invalidCourseIds.join(', ')}` }, 400)
        }

        // Get existing enrollments to skip
        const existingEnrollments = await prisma.enrollment.findMany({
            where: {
                studentId: { in: studentIds },
                courseId: { in: courseIds },
                status: { in: ['active', 'completed'] }
            },
            select: {
                studentId: true,
                courseId: true,
            }
        })

        const existingPairs = new Set(
            existingEnrollments.map(e => `${e.studentId}-${e.courseId}`)
        )

        // Create new enrollments
        const enrollmentsToCreate: { studentId: string; courseId: number; status: 'active'; startedAt: Date }[] = []
        for (const studentId of studentIds) {
            for (const courseId of courseIds) {
                const key = `${studentId}-${courseId}`
                if (!existingPairs.has(key)) {
                    enrollmentsToCreate.push({
                        studentId,
                        courseId,
                        status: 'active' as const,
                        startedAt: new Date(),
                    })
                }
            }
        }

        let created = 0
        if (enrollmentsToCreate.length > 0) {
            // Check if any canceled enrollments exist that we can reactivate
            const canceledEnrollments = await prisma.enrollment.findMany({
                where: {
                    studentId: { in: studentIds },
                    courseId: { in: courseIds },
                    status: 'canceled'
                },
                select: { id: true, studentId: true, courseId: true }
            })

            const canceledPairs = new Map(
                canceledEnrollments.map(e => [`${e.studentId}-${e.courseId}`, e.id])
            )

            // Reactivate canceled enrollments
            const toReactivate: string[] = []
            const toCreate: typeof enrollmentsToCreate = []

            for (const enrollment of enrollmentsToCreate) {
                const key = `${enrollment.studentId}-${enrollment.courseId}`
                const existingId = canceledPairs.get(key)
                if (existingId) {
                    toReactivate.push(existingId)
                } else {
                    toCreate.push(enrollment)
                }
            }

            if (toReactivate.length > 0) {
                await prisma.enrollment.updateMany({
                    where: { id: { in: toReactivate } },
                    data: {
                        status: 'active',
                        startedAt: new Date(),
                        completedAt: null,
                    }
                })
                created += toReactivate.length
            }

            if (toCreate.length > 0) {
                const result = await prisma.enrollment.createMany({
                    data: toCreate,
                    skipDuplicates: true,
                })
                created += result.count
            }
        }

        const skipped = (studentIds.length * courseIds.length) - enrollmentsToCreate.length

        return c.json({
            success: true,
            created,
            skipped,
            total: studentIds.length * courseIds.length,
        })
    } catch (error) {
        return handleError(c, error)
    }
})

// POST /curriculum/students/batch/unenroll - Batch unenroll students from courses
// Supports both JWT auth (admin/teacher) and API key auth (refunds from the payments site)
app.post('/batch/unenroll', async (c) => {
    try {
        // API key requests carry no user — authMiddleware skips JWT for them
        if (!isApiKeyAuth(c) && !hasAdminAccess(c.get('user'))) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const tenantId = getTenantIdFromContext(c)
        if (!tenantId) {
            return c.json({ error: 'Unauthorized' }, 401)
        }

        const body = await c.req.json()
        const parseResult = BatchUnenrollSchema.safeParse(body)

        if (!parseResult.success) {
            return c.json({
                error: 'Invalid request body',
                details: parseResult.error.flatten()
            }, 400)
        }

        const { studentIds, courseIds } = parseResult.data

        // Verify students belong to tenant
        const students = await prisma.student.findMany({
            where: {
                id: { in: studentIds },
                tenantId,
            },
            select: { id: true }
        })

        const validStudentIds = students.map(s => s.id)

        // Soft delete (cancel) enrollments
        const result = await prisma.enrollment.updateMany({
            where: {
                studentId: { in: validStudentIds },
                courseId: { in: courseIds },
                status: { in: ['active', 'completed'] }
            },
            data: {
                status: 'canceled',
                completedAt: new Date(),
            }
        })

        return c.json({
            success: true,
            canceled: result.count,
        })
    } catch (error) {
        return handleError(c, error)
    }
})

export default app
