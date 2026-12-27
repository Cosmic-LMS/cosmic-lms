import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { getStudentIdForUser, handleError } from './utils'
import {
    applyDecay,
    addActivity,
    getMomentumLevel,
    calculateDayStreak,
    type MomentumState,
    type ActivityType,
} from '../../lib/momentum'

type AuthContext = { Variables: { user: UserContext } }

const VALID_ACTIVITY_TYPES: ActivityType[] = [
    'lesson_completed',
    'assignment_submitted',
    'assignment_rework',
    'test_completed',
]

const app = new Hono<AuthContext>()

/**
 * GET /momentum
 * Returns the current momentum state for the authenticated user.
 * Applies lazy decay but does NOT persist it (read-only).
 */
app.get('/', async (c) => {
    try {
        const user = c.get('user')
        const studentId = await getStudentIdForUser(user)

        if (!studentId) {
            return c.json<MomentumState>({ momentum: 0, level: 'cold', dayStreak: 0 })
        }

        const student = await prisma.student.findUnique({
            where: { id: studentId },
            select: { momentum: true, momentumUpdatedAt: true }
        })

        if (!student) {
            return c.json<MomentumState>({ momentum: 0, level: 'cold', dayStreak: 0 })
        }

        const now = new Date()
        const momentum = applyDecay(student.momentum, student.momentumUpdatedAt, now)

        const dayStreak = await getActivityStreak(studentId, user.tenantId, now)

        return c.json<MomentumState>({
            momentum,
            level: getMomentumLevel(momentum),
            dayStreak,
        })
    } catch (error) {
        return handleError(c, error)
    }
})

/**
 * POST /momentum/record
 * Record an activity from the frontend (e.g. test completion).
 * Body: { type: ActivityType }
 */
app.post('/record', async (c) => {
    try {
        const user = c.get('user')
        const body = await c.req.json()
        const { type } = body as { type?: string }

        if (!type || !VALID_ACTIVITY_TYPES.includes(type as ActivityType)) {
            return c.json({ error: 'Invalid activity type' }, 400)
        }

        const studentId = await getStudentIdForUser(user)
        if (!studentId) {
            return c.json({ error: 'Student profile required' }, 400)
        }

        const state = await recordActivity(studentId, type as ActivityType)
        return c.json(state)
    } catch (error) {
        return handleError(c, error)
    }
})

/** Helper: get unique activity dates for streak calculation */
async function getActivityStreak(studentId: string, tenantId: string, now: Date): Promise<number> {
    const progressRecords = await prisma.userProgress.findMany({
        where: {
            studentId,
            student: { tenantId },
            lastAccessed: { not: null },
        },
        select: { lastAccessed: true },
    })

    const dates = progressRecords
        .filter((r): r is { lastAccessed: Date } => r.lastAccessed !== null)
        .map((r) => r.lastAccessed.toISOString().split('T')[0]!)

    return calculateDayStreak(dates, now)
}

/** Check if gamification_drive feature flag is enabled for a tenant */
async function isGamificationEnabled(tenantId: string): Promise<boolean> {
    const flag = await prisma.featureFlag.findUnique({
        where: { tenantId_key: { tenantId, key: 'gamification_drive' } },
        select: { enabled: true },
    })
    // Default to enabled if flag doesn't exist yet
    return flag?.enabled ?? true
}

/**
 * Called internally from backend handlers (lessons, assignments).
 * Updates momentum in the database.
 */
export async function recordActivity(
    studentId: string,
    activityType?: ActivityType
): Promise<MomentumState> {
    const student = await prisma.student.findUnique({
        where: { id: studentId },
        select: { momentum: true, momentumUpdatedAt: true, tenantId: true }
    })

    if (!student) {
        return { momentum: 0, level: 'cold', dayStreak: 0 }
    }

    // Skip if gamification is disabled for this tenant
    if (!await isGamificationEnabled(student.tenantId)) {
        return { momentum: 0, level: 'cold', dayStreak: 0 }
    }

    const now = new Date()
    const { momentum } = addActivity(
        student.momentum,
        student.momentumUpdatedAt,
        activityType,
        now
    )

    await prisma.student.update({
        where: { id: studentId },
        data: {
            momentum,
            momentumUpdatedAt: now,
        }
    })

    const dayStreak = await getActivityStreak(studentId, student.tenantId, now)

    return {
        momentum,
        level: getMomentumLevel(momentum),
        dayStreak,
    }
}

export default app
