import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { handleError, hasAdminAccess, getDisplayName } from './utils'

type AuthContext = { Variables: { user: UserContext } }

const app = new Hono<AuthContext>()

// Simple in-memory cache with TTL, max size, and periodic cleanup
const cache = new Map<string, { data: unknown; expiresAt: number }>()
const CACHE_TTL = 3 * 60 * 1000 // 3 minutes
const CACHE_MAX_SIZE = 200

function getCached<T>(key: string): T | null {
    const entry = cache.get(key)
    if (entry && entry.expiresAt > Date.now()) {
        return entry.data as T
    }
    cache.delete(key)
    return null
}

function setCache(key: string, data: unknown): void {
    // Evict oldest entries if cache is full
    if (cache.size >= CACHE_MAX_SIZE) {
        const firstKey = cache.keys().next().value
        if (firstKey) cache.delete(firstKey)
    }
    cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL })
}

// Periodic cleanup of expired entries every 5 minutes
setInterval(() => {
    const now = Date.now()
    for (const [key, entry] of cache) {
        if (entry.expiresAt <= now) cache.delete(key)
    }
}, 5 * 60 * 1000)

// GET /curriculum/analytics/school/overview - Fast overview + trends (count queries only)
app.get('/school/overview', async (c) => {
    try {
        const user = c.get('user')

        if (!hasAdminAccess(user)) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const tenantId = user.tenantId
        const cacheKey = `school-overview:${tenantId}`
        const cached = getCached(cacheKey)
        if (cached) return c.json(cached)

        const now = new Date()
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

        // All fast count/groupBy queries in parallel
        const [
            studentCounts,
            activeStudentsCount,
            enrollmentCounts,
            newStudentsLast30Days,
            enrollmentsLast30Days,
            completionsLast30Days,
        ] = await Promise.all([
            prisma.student.groupBy({
                by: ['status'],
                where: { tenantId },
                _count: { id: true }
            }),
            prisma.student.count({
                where: {
                    tenantId,
                    progress: {
                        some: { lastAccessed: { gte: thirtyDaysAgo } }
                    }
                }
            }),
            prisma.enrollment.groupBy({
                by: ['status'],
                where: { student: { tenantId } },
                _count: { id: true }
            }),
            prisma.student.count({
                where: { tenantId, createdAt: { gte: thirtyDaysAgo } }
            }),
            prisma.enrollment.count({
                where: {
                    student: { tenantId },
                    startedAt: { gte: thirtyDaysAgo },
                    status: { in: ['active', 'completed'] }
                }
            }),
            prisma.enrollment.count({
                where: {
                    student: { tenantId },
                    status: 'completed',
                    completedAt: { gte: thirtyDaysAgo }
                }
            }),
        ])

        const statusCounts = { active: 0, paused: 0, archived: 0 }
        studentCounts.forEach((item: { status: string; _count: { id: number } }) => {
            if (item.status in statusCounts) {
                statusCounts[item.status as keyof typeof statusCounts] = item._count.id
            }
        })
        const totalStudents = Object.values(statusCounts).reduce((a, b) => a + b, 0)

        const enrollmentStats = { active: 0, completed: 0, canceled: 0 }
        enrollmentCounts.forEach((item: { status: string; _count: { id: number } }) => {
            if (item.status in enrollmentStats) {
                enrollmentStats[item.status as keyof typeof enrollmentStats] = item._count.id
            }
        })
        const totalEnrollments = enrollmentStats.active + enrollmentStats.completed

        const averageCompletionRate = totalEnrollments > 0
            ? Math.round((enrollmentStats.completed / totalEnrollments) * 100)
            : 0

        const result = {
            overview: {
                totalStudents,
                activeStudents: activeStudentsCount,
                pausedStudents: statusCounts.paused,
                archivedStudents: statusCounts.archived,
                totalEnrollments,
                activeEnrollments: enrollmentStats.active,
                completedEnrollments: enrollmentStats.completed,
                averageCompletionRate,
            },
            trends: {
                newStudentsLast30Days,
                enrollmentsLast30Days,
                completionsLast30Days,
            },
        }

        setCache(cacheKey, result)
        return c.json(result)
    } catch (error) {
        return handleError(c, error)
    }
})

// GET /curriculum/analytics/school/courses - Course stats with progress (heavy)
app.get('/school/courses', async (c) => {
    try {
        const user = c.get('user')

        if (!hasAdminAccess(user)) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const tenantId = user.tenantId
        const cacheKey = `school-courses:${tenantId}`
        const cached = getCached(cacheKey)
        if (cached) return c.json(cached)

        const courses = await prisma.course.findMany({
            where: { tenantId },
            select: {
                id: true,
                title: true,
                enrollments: {
                    where: { status: { in: ['active', 'completed'] } },
                    select: { status: true, studentId: true }
                },
                sections: {
                    select: {
                        lessons: { select: { id: true } }
                    }
                }
            }
        })

        const allLessonIds: number[] = []
        const courseToLessons = new Map<number, number[]>()
        const courseToStudents = new Map<number, string[]>()

        for (const course of courses) {
            const lessonIds = course.sections.flatMap(s => s.lessons.map(l => l.id))
            courseToLessons.set(course.id, lessonIds)
            courseToStudents.set(course.id, course.enrollments.map(e => e.studentId))
            allLessonIds.push(...lessonIds)
        }

        const progressRecords: Array<{ studentId: string; lessonId: number }> = allLessonIds.length > 0
            ? await prisma.userProgress.findMany({
                where: {
                    lessonId: { in: allLessonIds },
                    status: 'completed',
                    student: { tenantId }
                },
                select: {
                    studentId: true,
                    lessonId: true,
                }
            })
            : []

        const completedByStudent = new Map<string, Set<number>>()
        for (const p of progressRecords) {
            if (!completedByStudent.has(p.studentId)) {
                completedByStudent.set(p.studentId, new Set())
            }
            completedByStudent.get(p.studentId)!.add(p.lessonId)
        }

        const courseStats = courses.map(course => {
            const enrolledCount = course.enrollments.length
            const activeCount = course.enrollments.filter(e => e.status === 'active').length
            const completedCount = course.enrollments.filter(e => e.status === 'completed').length

            const lessonIds = courseToLessons.get(course.id) || []
            const enrolledStudentIds = courseToStudents.get(course.id) || []

            let averageProgress = 0
            if (enrolledCount > 0 && lessonIds.length > 0) {
                let completedLessonsCount = 0
                const lessonIdSet = new Set(lessonIds)
                for (const studentId of enrolledStudentIds) {
                    const studentCompleted = completedByStudent.get(studentId)
                    if (studentCompleted) {
                        for (const lessonId of studentCompleted) {
                            if (lessonIdSet.has(lessonId)) {
                                completedLessonsCount++
                            }
                        }
                    }
                }
                const totalPossibleLessons = enrolledCount * lessonIds.length
                averageProgress = Math.round((completedLessonsCount / totalPossibleLessons) * 100)
            }

            return {
                courseId: course.id,
                courseTitle: course.title,
                enrolledCount,
                activeCount,
                completedCount,
                averageProgress,
            }
        })

        const result = {
            courseStats: courseStats.sort((a, b) => b.enrolledCount - a.enrolledCount),
        }

        setCache(cacheKey, result)
        return c.json(result)
    } catch (error) {
        return handleError(c, error)
    }
})

// GET /curriculum/analytics/students - Student segmentation analytics
app.get('/students', async (c) => {
    try {
        const user = c.get('user')

        if (!hasAdminAccess(user)) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const tenantId = user.tenantId
        const cacheKey = `students:${tenantId}`
        const cached = getCached(cacheKey)
        if (cached) return c.json(cached)

        const now = new Date()
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

        const [students, stuckStudents] = await Promise.all([
            prisma.student.findMany({
                where: {
                    tenantId,
                    status: 'active',
                },
                select: {
                    id: true,
                    email: true,
                    firstName: true,
                    lastName: true,
                    enrollments: {
                        where: { status: { in: ['active', 'completed'] } },
                        select: { status: true }
                    },
                    progress: {
                        select: { lastAccessed: true, status: true },
                        orderBy: { lastAccessed: 'desc' },
                        take: 1
                    }
                }
            }),
            prisma.enrollment.findMany({
                where: {
                    student: {
                        tenantId,
                        progress: {
                            none: { lastAccessed: { gte: fourteenDaysAgo } }
                        }
                    },
                    status: 'active',
                },
                select: {
                    id: true,
                    courseId: true,
                    studentId: true,
                    student: {
                        select: {
                            id: true,
                            email: true,
                            firstName: true,
                            lastName: true,
                        }
                    },
                    course: {
                        select: {
                            title: true,
                            sections: {
                                select: {
                                    lessons: { select: { id: true } }
                                }
                            }
                        }
                    }
                }
            }),
        ])

        const segments = {
            active: 0,
            atRisk: 0,
            inactive: 0,
            completed: 0,
        }

        const topPerformers: Array<{
            studentId: string
            name: string
            email: string
            completedCourses: number
            avgProgress: number
        }> = []

        for (const student of students) {
            const lastActivity = student.progress[0]?.lastAccessed
            const completedCourses = student.enrollments.filter(e => e.status === 'completed').length
            const name = getDisplayName(student)

            if (completedCourses > 0) {
                segments.completed++
                topPerformers.push({
                    studentId: student.id,
                    name,
                    email: student.email,
                    completedCourses,
                    avgProgress: 100,
                })
            }

            if (lastActivity) {
                if (lastActivity >= sevenDaysAgo) {
                    segments.active++
                } else if (lastActivity >= fourteenDaysAgo) {
                    segments.active++
                } else if (lastActivity >= thirtyDaysAgo) {
                    segments.atRisk++
                } else {
                    segments.inactive++
                }
            } else {
                segments.inactive++
            }
        }

        const allStuckLessonIds: number[] = []
        const enrollmentLessonMap = new Map<string, number[]>()

        for (const enrollment of stuckStudents) {
            const lessonIds = enrollment.course.sections.flatMap(s => s.lessons.map(l => l.id))
            enrollmentLessonMap.set(enrollment.id, lessonIds)
            allStuckLessonIds.push(...lessonIds)
        }

        const allStuckProgress = allStuckLessonIds.length > 0
            ? await prisma.userProgress.findMany({
                where: {
                    lessonId: { in: [...new Set(allStuckLessonIds)] },
                    status: 'completed',
                    student: { tenantId }
                },
                select: {
                    studentId: true,
                    lessonId: true,
                    lastAccessed: true,
                }
            })
            : []

        const progressByStudent = new Map<string, Map<number, Date | null>>()
        for (const p of allStuckProgress) {
            if (!progressByStudent.has(p.studentId)) {
                progressByStudent.set(p.studentId, new Map())
            }
            const existing = progressByStudent.get(p.studentId)!.get(p.lessonId)
            if (!existing || (p.lastAccessed && (!existing || p.lastAccessed > existing))) {
                progressByStudent.get(p.studentId)!.set(p.lessonId, p.lastAccessed)
            }
        }

        const needsAttention: Array<{
            studentId: string
            name: string
            email: string
            lastActivity: string | null
            reason: string
            courseTitle: string
            progress: number
        }> = []

        for (const enrollment of stuckStudents) {
            const allLessonIds = enrollmentLessonMap.get(enrollment.id) || []
            if (allLessonIds.length === 0) continue

            const studentProgress = progressByStudent.get(enrollment.student.id)
            const completedLessonIds = allLessonIds.filter(id => studentProgress?.has(id))
            const progress = Math.round((completedLessonIds.length / allLessonIds.length) * 100)

            if (progress === 0 || progress === 100) continue

            let lastAccessed: Date | null = null
            for (const lessonId of completedLessonIds) {
                const accessed = studentProgress?.get(lessonId)
                if (accessed && (!lastAccessed || accessed > lastAccessed)) {
                    lastAccessed = accessed
                }
            }

            if (lastAccessed && lastAccessed >= fourteenDaysAgo) continue

            const name = getDisplayName(enrollment.student)

            needsAttention.push({
                studentId: enrollment.student.id,
                name,
                email: enrollment.student.email,
                lastActivity: lastAccessed?.toISOString() || null,
                reason: `Stuck at ${progress}%`,
                courseTitle: enrollment.course.title,
                progress,
            })
        }

        topPerformers.sort((a, b) => b.completedCourses - a.completedCourses)
        needsAttention.sort((a, b) => {
            if (!a.lastActivity && b.lastActivity) return -1
            if (a.lastActivity && !b.lastActivity) return 1
            if (a.lastActivity && b.lastActivity) {
                return new Date(a.lastActivity).getTime() - new Date(b.lastActivity).getTime()
            }
            return 0
        })

        const result = {
            segments,
            topPerformers: topPerformers.slice(0, 10),
            needsAttention: needsAttention.slice(0, 20),
        }

        setCache(cacheKey, result)
        return c.json(result)
    } catch (error) {
        return handleError(c, error)
    }
})

export default app
