import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { handleError, parseId } from './utils'

type AuthContext = { Variables: { user: UserContext } }

const app = new Hono<AuthContext>()

app.get('/:sectionId/lessons', async (c) => {
    try {
        const user = c.get('user')
        const sectionId = parseId(c.req.param('sectionId'))

        // Verify section belongs to a course in the tenant
        const section = await prisma.section.findUnique({
            where: { id: sectionId },
            include: { course: true }
        })

        if (!section || section.course.tenantId !== user.tenantId) {
            // Return empty list or 404? 404 seems appropriate if section doesn't exist for this tenant
            return c.json({ error: 'Section not found' }, 404)
        }

        const lessons = await prisma.lesson.findMany({
            where: { sectionId },
            orderBy: { position: 'asc' },
        })

        return c.json({ lessons })
    } catch (error) {
        return handleError(c, error)
    }
})

export default app
