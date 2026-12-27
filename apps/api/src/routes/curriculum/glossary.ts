import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { handleError, parseId } from './utils'

type AuthContext = { Variables: { user: UserContext } }

const app = new Hono<AuthContext>()

app.get('/term-by-id/:id', async (c) => {
    try {
        const user = c.get('user')
        const id = c.req.param('id')

        const term = await prisma.glossaryTerm.findUnique({
            where: { id },
            include: { profession: { select: { tenantId: true } } },
        })
        if (!term || !term.isActive || term.profession.tenantId !== user.tenantId) {
            return c.json({ error: 'Term not found' }, 404)
        }

        return c.json({
            term: {
                id: term.id,
                professionId: term.professionId,
                slug: term.slug,
                title: term.title,
                shortDefinition: term.shortDefinition,
                hasContent: term.content !== null && term.content !== undefined,
            },
        })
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
            select: { tenantId: true },
        })
        if (!profession || profession.tenantId !== user.tenantId) {
            return c.json({ error: 'Profession not found' }, 404)
        }

        const terms = await prisma.glossaryTerm.findMany({
            where: { professionId, isActive: true },
            orderBy: { title: 'asc' },
            select: {
                id: true,
                slug: true,
                title: true,
                shortDefinition: true,
                linkedCourseIds: true,
                content: true,
            },
        })

        return c.json({ terms })
    } catch (error) {
        return handleError(c, error)
    }
})

app.get('/:professionId/term/:slug', async (c) => {
    try {
        const user = c.get('user')
        const professionId = parseId(c.req.param('professionId'))
        const slug = c.req.param('slug')

        const profession = await prisma.profession.findUnique({
            where: { id: professionId },
            select: { tenantId: true },
        })
        if (!profession || profession.tenantId !== user.tenantId) {
            return c.json({ error: 'Profession not found' }, 404)
        }

        const term = await prisma.glossaryTerm.findUnique({
            where: { professionId_slug: { professionId, slug } },
        })
        if (!term || !term.isActive) {
            return c.json({ error: 'Term not found' }, 404)
        }

        return c.json({ term })
    } catch (error) {
        return handleError(c, error)
    }
})

export default app
