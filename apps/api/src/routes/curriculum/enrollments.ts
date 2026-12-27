import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { getStudentIdForUser, handleError } from './utils'
import { getEmailService } from '../../lib/email'
import type { EmailLocale } from '../../lib/email'
import { isApiKeyAuth, getTenantIdFromContext } from '../../middleware/apiKeyAuth'

type AuthContext = { Variables: { user: UserContext; apiKeyAuth?: boolean; tenantId?: string } }

const app = new Hono<AuthContext>()

// POST /curriculum/enrollments - Create enrollments (batch)
// Supports both JWT auth (admin/teacher) and API key auth (for external integrations)
app.post('/', async (c) => {
    try {
        const user = c.get('user')

        // For JWT auth, only admin and teacher can create enrollments
        if (!isApiKeyAuth(c)) {
            if (!user?.roles.includes('admin') && !user?.roles.includes('teacher')) {
                return c.json({ error: 'Forbidden' }, 403)
            }
        }

        const tenantId = getTenantIdFromContext(c)
        if (!tenantId) {
            return c.json({ error: 'Unauthorized' }, 401)
        }

        const body = await c.req.json()
        const { studentId, courseIds } = body

        if (!studentId || !Array.isArray(courseIds) || courseIds.length === 0) {
            return c.json({ error: 'studentId and courseIds array are required' }, 400)
        }

        // Verify student exists and belongs to the same tenant
        const student = await prisma.student.findFirst({
            where: {
                id: studentId,
                tenantId
            }
        })

        if (!student) {
            return c.json({ error: 'Student not found' }, 404)
        }

        // Verify all courses exist and are active
        const courses = await prisma.course.findMany({
            where: {
                id: { in: courseIds },
                tenantId,
                isActive: true
            }
        })

        if (courses.length !== courseIds.length) {
            return c.json({ error: 'One or more courses not found or inactive' }, 400)
        }

        // Create enrollments (skip existing ones)
        let created = 0
        let skipped = 0
        const enrollments = []

        for (const courseId of courseIds) {
            const existing = await prisma.enrollment.findUnique({
                where: {
                    studentId_courseId: {
                        studentId,
                        courseId
                    }
                }
            })

            if (existing) {
                if (existing.status === 'canceled') {
                    const updated = await prisma.enrollment.update({
                        where: { id: existing.id },
                        data: {
                            status: 'active',
                            startedAt: new Date(),
                            completedAt: null
                        }
                    })
                    created++
                    enrollments.push(updated)
                } else {
                    skipped++
                    enrollments.push(existing)
                }
            } else {
                const enrollment = await prisma.enrollment.create({
                    data: {
                        studentId,
                        courseId,
                        status: 'active',
                        startedAt: new Date()
                    }
                })
                created++
                enrollments.push(enrollment)
            }
        }

        // Send enrollment notification emails
        if (created > 0) {
            try {
                const locale = (c.req.header('Accept-Language')?.startsWith('ru') ? 'ru' : 'en') as EmailLocale
                const emailService = getEmailService(tenantId)

                // Send email for each newly created or reactivated enrollment
                for (const enrollment of enrollments) {
                    const course = courses.find(c => c.id === enrollment.courseId)
                    if (course) {
                        await emailService.sendEnrollmentNotification(
                            student.email,
                            course.title,
                            locale
                        )
                    }
                }
            } catch (emailError) {
                // Log error but don't fail the request
                console.error('Failed to send enrollment emails:', emailError)
            }
        }

        return c.json({ created, skipped, enrollments })
    } catch (error) {
        return handleError(c, error)
    }
})

// DELETE /curriculum/enrollments/:id - Delete enrollment
app.delete('/:id', async (c) => {
    try {
        const user = c.get('user')

        // Only admin and teacher can delete enrollments
        if (!user.roles.includes('admin') && !user.roles.includes('teacher')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const enrollmentId = c.req.param('id')

        if (!enrollmentId) {
            return c.json({ error: 'Enrollment ID is required' }, 400)
        }

        // Verify enrollment exists and belongs to the same tenant
        const enrollment = await prisma.enrollment.findFirst({
            where: {
                id: enrollmentId,
                student: {
                    tenantId: user.tenantId
                }
            }
        })

        if (!enrollment) {
            return c.json({ error: 'Enrollment not found' }, 404)
        }

        // Soft delete: update status to 'canceled'
        await prisma.enrollment.update({
            where: { id: enrollmentId },
            data: {
                status: 'canceled',
                completedAt: new Date()
            }
        })

        return c.json({ success: true })
    } catch (error) {
        return handleError(c, error)
    }
})

// GET /curriculum/enrollments/student/:studentId - Get student enrollments
app.get('/student/:studentId', async (c) => {
    try {
        const user = c.get('user')

        // Only admin and teacher can view student enrollments
        if (!user.roles.includes('admin') && !user.roles.includes('teacher')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const studentId = c.req.param('studentId')

        if (!studentId) {
            return c.json({ error: 'Student ID is required' }, 400)
        }

        // Verify student exists and belongs to the same tenant
        const student = await prisma.student.findFirst({
            where: {
                id: studentId,
                tenantId: user.tenantId
            }
        })

        if (!student) {
            return c.json({ error: 'Student not found' }, 404)
        }

        // Get enrollments with course info and progress
        const enrollments = await prisma.enrollment.findMany({
            where: {
                studentId,
                status: { in: ['active', 'completed'] }
            },
            include: {
                course: {
                    select: {
                        id: true,
                        title: true,
                        slug: true,
                        sections: {
                            where: { isActive: true },
                            orderBy: { position: 'asc' },
                            select: {
                                lessons: {
                                    where: { isActive: true },
                                    orderBy: { position: 'asc' },
                                    select: { id: true, slug: true }
                                }
                            }
                        }
                    }
                }
            },
            orderBy: { startedAt: 'desc' }
        })

        // Get user progress for calculating completion
        const userProgress = await prisma.userProgress.findMany({
            where: {
                studentId,
                student: {
                    tenantId: user.tenantId
                }
            },
            select: {
                lessonId: true,
                status: true,
                lesson: {
                    select: {
                        section: {
                            select: { courseId: true }
                        }
                    }
                }
            }
        })

        const completedLessonIds = new Set(
            userProgress.filter(p => p.status === 'completed').map(p => p.lessonId)
        )

        const enrichedEnrollments = enrollments.map(enrollment => {
            const courseLessonIds = enrollment.course.sections.flatMap(s => s.lessons.map(l => l.id))
            const totalLessons = courseLessonIds.length
            const completedLessonsCount = courseLessonIds.filter(id => completedLessonIds.has(id)).length
            const progress = totalLessons > 0 ? Math.round((completedLessonsCount / totalLessons) * 100) : 0

            return {
                id: enrollment.id,
                courseId: enrollment.courseId,
                courseTitle: enrollment.course.title,
                status: enrollment.status,
                startedAt: enrollment.startedAt?.toISOString(),
                progress
            }
        })

        return c.json({ enrollments: enrichedEnrollments })
    } catch (error) {
        return handleError(c, error)
    }
})

app.get('/:userId', async (c) => {
    try {
        const userId = c.req.param('userId')
        const currentUser = c.get('user')

        if (!userId) {
            return c.json({ error: 'User ID is required' }, 400)
        }

        // Security check: ensure user can only view their own enrollments
        // Unless they are an admin (optional extension, but strictly enforcing ownership for now)
        if (currentUser.userId !== userId && !currentUser.roles.includes('admin')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        // Get the actual studentId from the students table
        // The userId from JWT might not match studentId directly
        const studentId = await getStudentIdForUser(currentUser)

        if (!studentId) {
            // No student record found - return empty enrollments
            return c.json({ enrollments: [] })
        }

        // Optimized query: Fetch enrollments with course info and calculate progress in fewer queries
        // Note: Prisma doesn't support complex aggregations in a single findMany easily without raw SQL or post-processing,
        // but we can optimize by fetching all necessary data upfront.

        const enrollments = await prisma.enrollment.findMany({
            where: {
                studentId: studentId,
                status: { in: ['active', 'completed'] },
                // Implicitly filtered by student's tenant via studentId, but good to be explicit if possible.
                // However, enrollment doesn't have tenantId directly, it links to student/course which have it.
                // Since we verify userId matches currentUser (who has tenantId), we are safe.
                student: {
                    tenantId: currentUser.tenantId
                }
            },
            include: {
                course: {
                    select: {
                        id: true,
                        title: true,
                        slug: true,
                        sections: {
                            where: { isActive: true },
                            orderBy: { position: 'asc' },
                            select: {
                                lessons: {
                                    where: { isActive: true },
                                    orderBy: { position: 'asc' },
                                    select: { id: true, slug: true }
                                }
                            }
                        }
                    },
                },
            },
        })

        // Fetch all progress for this user (not just completed) to get lastAccessed info
        const userProgress = await prisma.userProgress.findMany({
            where: {
                studentId: studentId,
                student: {
                    tenantId: currentUser.tenantId
                }
            },
            select: {
                lessonId: true,
                status: true,
                lastAccessed: true,
                lesson: {
                    select: {
                        section: {
                            select: { courseId: true }
                        }
                    }
                }
            }
        })

        // Build maps for quick lookup
        const completedLessonIds = new Set(
            userProgress.filter(p => p.status === 'completed').map(p => p.lessonId)
        )
        const progressByLessonId = new Map(
            userProgress.map(p => [p.lessonId, p])
        )

        // For staff users we might not have explicit enrollments (shadow student scenario).
        // If progress exists for a course without enrollment, create an enrollment on the fly
        // so dashboard/library can display progress/resume data.
        const isStaffUser = currentUser.roles.includes('admin') || currentUser.roles.includes('teacher')
        if (isStaffUser) {
            const enrollmentCourseIds = new Set(enrollments.map(enrollment => enrollment.courseId))
            const missingCourseIds = new Set<number>()

            for (const progressRecord of userProgress) {
                const courseId = progressRecord.lesson?.section?.courseId
                if (courseId && !enrollmentCourseIds.has(courseId)) {
                    missingCourseIds.add(courseId)
                }
            }

            if (missingCourseIds.size > 0) {
                for (const courseId of missingCourseIds) {
                    const course = await prisma.course.findFirst({
                        where: {
                            id: courseId,
                            tenantId: currentUser.tenantId,
                            isActive: true
                        },
                        select: {
                            id: true,
                            title: true,
                            slug: true,
                            sections: {
                                where: { isActive: true },
                                orderBy: { position: 'asc' },
                                select: {
                                    lessons: {
                                        where: { isActive: true },
                                        orderBy: { position: 'asc' },
                                        select: { id: true, slug: true }
                                    }
                                }
                            }
                        }
                    })

                    if (!course) continue

                    const enrollmentRecord = await prisma.enrollment.create({
                        data: {
                            studentId,
                            courseId,
                            status: 'active',
                            startedAt: new Date()
                        }
                    })

                    enrollments.push({
                        ...enrollmentRecord,
                        course
                    })
                    enrollmentCourseIds.add(courseId)
                }
            }
        }

        // Build a map from lesson ID to slug for resume lesson lookup
        const lessonSlugMap = new Map<number, string | null>()
        for (const enrollment of enrollments) {
            for (const section of enrollment.course.sections) {
                for (const lesson of section.lessons) {
                    lessonSlugMap.set(lesson.id, lesson.slug)
                }
            }
        }

        const enrichedEnrollments = enrollments.map(enrollment => {
            // Flatten all lesson IDs for the course
            const courseLessonIds = enrollment.course.sections.flatMap(s => s.lessons.map(l => l.id))
            const totalLessons = courseLessonIds.length
            const sectionsCount = enrollment.course.sections.length

            // Count how many of these lessons are completed
            const completedLessonsCount = courseLessonIds.filter(id => completedLessonIds.has(id)).length

            const progress = totalLessons > 0 ? Math.round((completedLessonsCount / totalLessons) * 100) : 0

            // Find first incomplete lesson (resume point)
            let resumeLessonId = courseLessonIds.find(id => !completedLessonIds.has(id))

            // If all completed (and there are lessons), or if no incomplete found, default to first lesson
            if (!resumeLessonId && courseLessonIds.length > 0) {
                resumeLessonId = courseLessonIds[0]
            }

            // Find the most recent lastAccessed date for lessons in this course
            let lastAccessedAt: Date | null = null
            for (const lessonId of courseLessonIds) {
                const progressRecord = progressByLessonId.get(lessonId)
                if (progressRecord?.lastAccessed) {
                    if (!lastAccessedAt || progressRecord.lastAccessed > lastAccessedAt) {
                        lastAccessedAt = progressRecord.lastAccessed
                    }
                }
            }

            return {
                id: enrollment.id,
                userId: userId, // Return the original userId from the request for frontend compatibility
                courseId: enrollment.courseId,
                enrolledAt: enrollment.startedAt?.toISOString() || new Date().toISOString(),
                completedAt: enrollment.completedAt?.toISOString(),
                progress,
                resumeLessonId,
                resumeLessonSlug: resumeLessonId ? lessonSlugMap.get(resumeLessonId) ?? null : null,
                lastAccessedAt: lastAccessedAt?.toISOString() || null,
                lessonsCount: totalLessons,
                completedLessonsCount,
                sectionsCount
            }
        })

        return c.json({ enrollments: enrichedEnrollments })
    } catch (error) {
        return handleError(c, error)
    }
})

export default app
