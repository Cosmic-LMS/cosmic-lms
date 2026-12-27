import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { handleError } from './utils'
import { parseStudentMeta, parseStaffMeta } from '../../lib/telegram'
import { parseTenantMetadata } from '../../lib/metadata'

type AuthContext = { Variables: { user: UserContext } }

const app = new Hono<AuthContext>()

// Get notifications for current user (personal + broadcast)
app.get('/', async (c) => {
    try {
        const user = c.get('user')
        const now = new Date()

        // 1. Personal notifications (userEmail = current user)
        const personal = await prisma.notification.findMany({
            where: {
                tenantId: user.tenantId,
                userEmail: user.email,
                active: true,
                OR: [
                    { expiresAt: null },
                    { expiresAt: { gt: now } },
                ],
            },
            orderBy: { createdAt: 'desc' },
            take: 7,
        })

        // 2. Broadcast notifications (userEmail = null), with dismissal info
        const broadcasts = await prisma.notification.findMany({
            where: {
                tenantId: user.tenantId,
                userEmail: null,
                active: true,
                OR: [
                    { expiresAt: null },
                    { expiresAt: { gt: now } },
                ],
            },
            include: {
                dismissals: {
                    where: { userEmail: user.email, tenantId: user.tenantId },
                    take: 1,
                },
            },
            orderBy: { createdAt: 'desc' },
            take: 3,
        })

        // 3. Filter broadcasts by audienceFilter
        const filteredBroadcasts = await filterByAudience(broadcasts, user)

        // Build dismissed set for quick lookup
        const dismissedIds = new Set(
            filteredBroadcasts
                .filter((b) => b.dismissals.length > 0)
                .map((b) => b.id)
        )

        // Merge and sort by createdAt desc
        const all = [...personal, ...filteredBroadcasts].sort(
            (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
        )

        const notifications = all.map((n) => ({
            id: n.id,
            type: n.type,
            titleKey: n.titleKey,
            messageKey: n.messageKey,
            data: n.data as Record<string, unknown> | null,
            link: n.link,
            icon: n.icon,
            isRead: n.userEmail ? !!n.readAt : dismissedIds.has(n.id),
            createdAt: n.createdAt.toISOString(),
        }))

        const unreadCount = notifications.filter((n) => !n.isRead).length

        // Show telegram promo if bot configured but user not connected
        let telegramPromo = false
        const tenant = await prisma.tenant.findUnique({
            where: { id: user.tenantId },
            select: { metadata: true },
        })
        if (tenant) {
            const tenantMeta = parseTenantMetadata(tenant.metadata)
            const botConfigured = !!(tenantMeta.telegram?.botToken && tenantMeta.telegram?.botUsername)
            if (botConfigured) {
                const [staff, student] = await Promise.all([
                    prisma.staff.findFirst({
                        where: { tenantId: user.tenantId, email: user.email },
                        select: { metadata: true },
                    }),
                    prisma.student.findFirst({
                        where: { tenantId: user.tenantId, email: user.email },
                        select: { metadata: true },
                    }),
                ])
                const hasTelegram = !!(
                    parseStaffMeta(staff?.metadata).telegramChatId ||
                    parseStudentMeta(student?.metadata).telegramChatId
                )
                telegramPromo = !hasTelegram
            }
        }

        return c.json({ notifications, unreadCount, telegramPromo })
    } catch (error) {
        return handleError(c, error)
    }
})

// Mark all notifications as read (must be before /:id/read to avoid being shadowed)
app.post('/read-all', async (c) => {
    try {
        const user = c.get('user')

        // Personal notifications
        await prisma.notification.updateMany({
            where: {
                tenantId: user.tenantId,
                userEmail: user.email,
                readAt: null,
            },
            data: { readAt: new Date() },
        })

        // Broadcast notifications — create dismissals for undismissed ones
        const undismissedBroadcasts = await prisma.notification.findMany({
            where: {
                tenantId: user.tenantId,
                userEmail: null,
                active: true,
                dismissals: {
                    none: { userEmail: user.email, tenantId: user.tenantId },
                },
            },
            select: { id: true },
        })

        if (undismissedBroadcasts.length > 0) {
            await prisma.notificationDismissal.createMany({
                data: undismissedBroadcasts.map((n) => ({
                    notificationId: n.id,
                    userEmail: user.email,
                    tenantId: user.tenantId,
                })),
                skipDuplicates: true,
            })
        }

        return c.json({ success: true })
    } catch (error) {
        return handleError(c, error)
    }
})

// Mark notification as read (personal → readAt, broadcast → dismissal)
app.post('/:id/read', async (c) => {
    try {
        const user = c.get('user')
        const id = c.req.param('id')

        const notification = await prisma.notification.findFirst({
            where: { id, tenantId: user.tenantId },
        })

        if (!notification) {
            return c.json({ error: 'Notification not found' }, 404)
        }

        if (notification.userEmail) {
            // Personal notification — only allow owner to mark as read
            if (notification.userEmail !== user.email) {
                return c.json({ error: 'Notification not found' }, 404)
            }
            await prisma.notification.updateMany({
                where: { id, userEmail: user.email, readAt: null },
                data: { readAt: new Date() },
            })
        } else {
            // Broadcast notification — use dismissal table
            await prisma.notificationDismissal.upsert({
                where: {
                    notificationId_userEmail_tenantId: {
                        notificationId: id,
                        userEmail: user.email,
                        tenantId: user.tenantId,
                    },
                },
                create: {
                    notificationId: id,
                    userEmail: user.email,
                    tenantId: user.tenantId,
                },
                update: {},
            })
        }

        return c.json({ success: true })
    } catch (error) {
        return handleError(c, error)
    }
})

// Dismiss a broadcast notification
app.post('/:id/dismiss', async (c) => {
    try {
        const user = c.get('user')
        const id = c.req.param('id')

        // Verify it's a broadcast notification in user's tenant
        const notification = await prisma.notification.findFirst({
            where: {
                id,
                tenantId: user.tenantId,
                userEmail: null,
            },
        })

        if (!notification) {
            return c.json({ error: 'Notification not found' }, 404)
        }

        await prisma.notificationDismissal.upsert({
            where: {
                notificationId_userEmail_tenantId: {
                    notificationId: id,
                    userEmail: user.email,
                    tenantId: user.tenantId,
                },
            },
            create: {
                notificationId: id,
                userEmail: user.email,
                tenantId: user.tenantId,
            },
            update: {},
        })

        return c.json({ success: true })
    } catch (error) {
        return handleError(c, error)
    }
})

// Filter broadcast notifications by audienceFilter
async function filterByAudience<T extends { audienceFilter: string | null }>(
    notifications: T[],
    user: UserContext
): Promise<T[]> {
    const needsTelegramCheck = notifications.some((n) => n.audienceFilter === 'no_telegram')

    let hasTelegram = false
    if (needsTelegramCheck) {
        const [staff, student] = await Promise.all([
            prisma.staff.findFirst({
                where: { tenantId: user.tenantId, email: user.email },
                select: { metadata: true },
            }),
            prisma.student.findFirst({
                where: { tenantId: user.tenantId, email: user.email },
                select: { metadata: true },
            }),
        ])

        const staffMeta = parseStaffMeta(staff?.metadata)
        const studentMeta = parseStudentMeta(student?.metadata)
        hasTelegram = !!(staffMeta.telegramChatId || studentMeta.telegramChatId)
    }

    return notifications.filter((n) => {
        if (!n.audienceFilter) return true
        if (n.audienceFilter === 'no_telegram') return !hasTelegram
        return true
    })
}

export default app
