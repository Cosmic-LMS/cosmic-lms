import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { handleError, parseId, getStudentIdForUser } from './utils'

type AuthContext = { Variables: { user: UserContext } }

const app = new Hono<AuthContext>()

app.get('/', async (c) => {
    try {
        const user = c.get('user')
        const professions = await prisma.profession.findMany({
            where: {
                tenantId: user.tenantId
            },
            orderBy: { position: 'asc' },
        })

        return c.json({ professions })
    } catch (error) {
        return handleError(c, error)
    }
})

// Get profession with latest user progress (must be before /:professionId)
app.get('/last-active', async (c) => {
    try {
        const user = c.get('user')
        const studentId = await getStudentIdForUser(user)

        if (!studentId) {
            return c.json({ professionId: null })
        }

        // Find the most recent user progress entry
        const lastProgress = await prisma.userProgress.findFirst({
            where: {
                studentId,
            },
            orderBy: [
                { lastAccessed: 'desc' },
            ],
            select: {
                lesson: {
                    select: {
                        section: {
                            select: {
                                course: {
                                    select: {
                                        professionId: true,
                                        tenantId: true,
                                    }
                                }
                            }
                        }
                    }
                }
            }
        })

        if (!lastProgress) {
            return c.json({ professionId: null })
        }

        const professionId = lastProgress.lesson.section.course.professionId
        const courseTenantId = lastProgress.lesson.section.course.tenantId

        // Verify the profession belongs to user's tenant
        if (courseTenantId !== user.tenantId) {
            return c.json({ professionId: null })
        }

        return c.json({ professionId })
    } catch (error) {
        return handleError(c, error)
    }
})

app.get('/:professionId', async (c) => {
    try {
        const user = c.get('user')
        const professionId = parseId(c.req.param('professionId'))
        const profession = await prisma.profession.findUnique({
            where: { id: professionId },
            include: {
                courses: {
                    where: {
                        tenantId: user.tenantId
                    },
                    orderBy: { position: 'asc' },
                    include: {
                        sections: {
                            orderBy: { position: 'asc' },
                            include: {
                                lessons: { orderBy: { position: 'asc' } },
                            },
                        },
                    },
                },
            },
        })

        if (!profession || profession.tenantId !== user.tenantId) {
            return c.json({ error: 'Profession not found' }, 404)
        }

        return c.json({ profession })
    } catch (error) {
        return handleError(c, error)
    }
})

app.get('/:professionId/courses', async (c) => {
    try {
        const user = c.get('user')
        const professionId = parseId(c.req.param('professionId'))

        // Verify profession belongs to tenant
        const profession = await prisma.profession.findUnique({
            where: { id: professionId }
        })

        if (!profession || profession.tenantId !== user.tenantId) {
            return c.json({ error: 'Profession not found' }, 404)
        }

        const courses = await prisma.course.findMany({
            where: {
                professionId,
                tenantId: user.tenantId
            },
            orderBy: { position: 'asc' },
            include: {
                sections: {
                    orderBy: { position: 'asc' },
                    select: {
                        id: true,
                        title: true,
                        position: true,
                        isActive: true,
                        lessons: {
                            orderBy: { position: 'asc' },
                            select: { id: true, slug: true, isActive: true },
                            take: 1,
                        },
                    },
                },
            },
        })

        // Consumers (glossary "linked courses") link straight to the first lesson,
        // so they need to know which of these courses the user can actually open.
        const isStaff = user.roles.includes('admin') || user.roles.includes('teacher')
        let enrolledCourseIds = new Set<number>()
        if (isStaff) {
            enrolledCourseIds = new Set(courses.map((c) => c.id))
        } else {
            const studentId = await getStudentIdForUser(user)
            if (studentId) {
                const enrollments = await prisma.enrollment.findMany({
                    where: {
                        studentId,
                        courseId: { in: courses.map((c) => c.id) },
                        status: { in: ['active', 'completed'] },
                    },
                    select: { courseId: true },
                })
                enrolledCourseIds = new Set(enrollments.map((e) => e.courseId))
            }
        }

        const enriched = courses.map((course) => {
            let firstLessonId: number | null = null
            let firstLessonSlug: string | null = null
            for (const section of course.sections) {
                if (!section.isActive) continue
                const lesson = section.lessons.find((l) => l.isActive)
                if (lesson) {
                    firstLessonId = lesson.id
                    firstLessonSlug = lesson.slug ?? null
                    break
                }
            }
            const { sections, ...rest } = course
            return {
                ...rest,
                sections: sections.map(({ lessons, ...s }) => s),
                firstLessonId,
                firstLessonSlug,
                isEnrolled: enrolledCourseIds.has(course.id),
            }
        })

        return c.json({ courses: enriched })
    } catch (error) {
        return handleError(c, error)
    }
})

export default app
