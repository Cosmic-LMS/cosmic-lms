import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { handleError, getStudentIdForUser } from './utils'

type AuthContext = { Variables: { user: UserContext } }

const app = new Hono<AuthContext>()

app.get('/', async (c) => {
    try {
        const user = c.get('user')
        const query = c.req.query('q')?.trim().toLowerCase()

        if (!query || query.length < 2) {
            return c.json({ courses: [], lessons: [] })
        }

        // Check if user is staff (has full access)
        const isStaff = user.roles.includes('admin') || user.roles.includes('teacher')

        // Get student's enrolled course IDs
        let enrolledCourseIds: number[] = []
        if (!isStaff) {
            const studentId = await getStudentIdForUser(user)
            if (studentId) {
                const enrollments = await prisma.enrollment.findMany({
                    where: {
                        studentId,
                        status: { in: ['active', 'completed'] }
                    },
                    select: { courseId: true }
                })
                enrolledCourseIds = enrollments.map(e => e.courseId)
            }
        }

        // Search courses
        const coursesRaw = await prisma.course.findMany({
            where: {
                tenantId: user.tenantId,
                isActive: true,
                OR: [
                    { title: { contains: query, mode: 'insensitive' } },
                    { description: { contains: query, mode: 'insensitive' } },
                ],
            },
            select: {
                id: true,
                title: true,
                slug: true,
                description: true,
            },
            take: 5,
        })

        // Add hasAccess flag to courses
        const courses = coursesRaw.map(course => ({
            ...course,
            hasAccess: isStaff || enrolledCourseIds.includes(course.id)
        }))

        // Search lessons
        const lessonsRaw = await prisma.lesson.findMany({
            where: {
                section: {
                    course: {
                        tenantId: user.tenantId,
                        isActive: true,
                    },
                },
                isActive: true,
                OR: [
                    { title: { contains: query, mode: 'insensitive' } },
                ],
            },
            select: {
                id: true,
                title: true,
                slug: true,
                type: true,
                section: {
                    select: {
                        title: true,
                        course: {
                            select: {
                                id: true,
                                title: true,
                                slug: true,
                            },
                        },
                    },
                },
            },
            take: 10,
        })

        // Add hasAccess flag to lessons based on course access
        const lessons = lessonsRaw.map(lesson => ({
            ...lesson,
            hasAccess: isStaff || enrolledCourseIds.includes(lesson.section.course.id)
        }))

        return c.json({ courses, lessons })
    } catch (error) {
        return handleError(c, error)
    }
})

export default app
