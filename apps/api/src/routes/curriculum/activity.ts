import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { getStudentIdForUser, handleError } from './utils'

type AuthContext = { Variables: { user: UserContext } }

const app = new Hono<AuthContext>()

/**
 * GET /activity/:userId
 * Returns activity data for the heatmap
 * Each day shows how many lessons were accessed/completed
 * Also returns the start date (first activity or enrollment date)
 */
app.get('/:userId', async (c) => {
    try {
        const userId = c.req.param('userId')
        const currentUser = c.get('user')

        if (!userId) {
            return c.json({ error: 'User ID is required' }, 400)
        }

        let studentId: string | null = null

        // Check if user is viewing their own activity by comparing with their studentId
        const currentUserStudentId = await getStudentIdForUser(currentUser)
        const isViewingOwnActivity = currentUserStudentId === userId || currentUser.userId === userId

        if (isViewingOwnActivity) {
            // User viewing their own activity
            studentId = currentUserStudentId
        } else {
            // Admin/teacher viewing another user's activity
            if (!currentUser.roles.includes('admin') && !currentUser.roles.includes('teacher')) {
                return c.json({ error: 'Forbidden' }, 403)
            }
            // The userId parameter is the studentId when viewing from admin
            // Verify the student exists in the same tenant
            const student = await prisma.student.findFirst({
                where: {
                    id: userId,
                    tenantId: currentUser.tenantId
                }
            })
            if (student) {
                studentId = student.id
            }
        }

        if (!studentId) {
            return c.json({ activity: [], startDate: null })
        }

        // Get the earliest enrollment date to determine when user started learning
        const earliestEnrollment = await prisma.enrollment.findFirst({
            where: {
                studentId: studentId,
                student: {
                    tenantId: currentUser.tenantId
                }
            },
            orderBy: {
                startedAt: 'asc'
            },
            select: {
                startedAt: true
            }
        })

        // Fetch all progress records (no date filter - we'll filter on frontend)
        const progressRecords = await prisma.userProgress.findMany({
            where: {
                studentId: studentId,
                student: {
                    tenantId: currentUser.tenantId
                }
            },
            select: {
                lessonId: true,
                lastAccessed: true,
                completedAt: true,
                status: true
            }
        })

        // Aggregate activity by date - count unique lessons per day
        const activityMap = new Map<string, Set<number>>()

        for (const record of progressRecords) {
            // Count by lastAccessed date
            if (record.lastAccessed) {
                const dateKey = record.lastAccessed.toISOString().split('T')[0] as string
                if (!activityMap.has(dateKey)) {
                    activityMap.set(dateKey, new Set())
                }
                activityMap.get(dateKey)!.add(record.lessonId)
            }
            // Also count by completedAt if it's a different date
            if (record.completedAt) {
                const completedDateKey = record.completedAt.toISOString().split('T')[0] as string
                const lastAccessedDateKey = record.lastAccessed?.toISOString().split('T')[0]
                if (completedDateKey !== lastAccessedDateKey) {
                    if (!activityMap.has(completedDateKey)) {
                        activityMap.set(completedDateKey, new Set())
                    }
                    activityMap.get(completedDateKey)!.add(record.lessonId)
                }
            }
        }

        // Convert to array format with counts
        const activity = Array.from(activityMap.entries()).map(([date, lessonIds]) => ({
            date,
            count: lessonIds.size
        }))

        // Sort by date
        activity.sort((a, b) => a.date.localeCompare(b.date))

        // Determine start date (earliest of: first activity or first enrollment)
        let startDate: string | null = null
        const firstActivity = activity[0]
        if (firstActivity) {
            startDate = firstActivity.date
        }
        if (earliestEnrollment?.startedAt) {
            const enrollmentDate = earliestEnrollment.startedAt.toISOString().split('T')[0] as string
            if (!startDate || enrollmentDate < startDate) {
                startDate = enrollmentDate
            }
        }

        return c.json({ activity, startDate })
    } catch (error) {
        return handleError(c, error)
    }
})

export default app
