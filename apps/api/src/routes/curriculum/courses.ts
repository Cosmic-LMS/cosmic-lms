import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { handleError, parseId } from './utils'
import { getTenantIdFromContext } from '../../middleware/apiKeyAuth'

type AuthContext = { Variables: { user: UserContext; apiKeyAuth?: boolean; tenantId?: string } }

const app = new Hono<AuthContext>()

app.get('/', async (c) => {
    try {
        const tenantId = getTenantIdFromContext(c)
        if (!tenantId) {
            return c.json({ error: 'Unauthorized' }, 401)
        }

        const courses = await prisma.course.findMany({
            where: {
                isActive: true,
                tenantId
            },
            orderBy: { position: 'asc' },
            include: {
                profession: {
                    select: {
                        id: true,
                        title: true,
                        slug: true,
                        position: true,
                    },
                },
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
                },
                _count: {
                    select: {
                        enrollments: {
                            where: { status: { in: ['active', 'completed'] } }
                        }
                    }
                }
            },
        })

        const enrichedCourses = courses.map(course => {
            const sectionsCount = course.sections.length
            const lessonsCount = course.sections.reduce((acc, section) => acc + section.lessons.length, 0)
            
            const firstSection = course.sections[0]
            const firstLesson = firstSection?.lessons[0]
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
            const { sections, _count, ...courseData } = course
            return {
                ...courseData,
                resumeLessonId: firstLesson?.id,
                resumeLessonSlug: firstLesson?.slug,
                lessonsCount,
                sectionsCount,
                enrolledCount: _count.enrollments
            }
        })

        return c.json({ courses: enrichedCourses })
    } catch (error) {
        return handleError(c, error)
    }
})

app.get('/:courseId', async (c) => {
    try {
        const tenantId = getTenantIdFromContext(c)
        if (!tenantId) {
            return c.json({ error: 'Unauthorized' }, 401)
        }

        const courseId = parseId(c.req.param('courseId'))
        const course = await prisma.course.findUnique({
            where: { id: courseId },
            include: {
                sections: {
                    orderBy: { position: 'asc' },
                    include: {
                        lessons: { orderBy: { position: 'asc' } },
                    },
                },
            },
        })

        if (!course || course.tenantId !== tenantId) {
            return c.json({ error: 'Course not found' }, 404)
        }

        return c.json({ course })
    } catch (error) {
        return handleError(c, error)
    }
})

export default app
