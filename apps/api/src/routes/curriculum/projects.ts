import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { handleError, parseId } from './utils'

type AuthContext = { Variables: { user: UserContext } }

const app = new Hono<AuthContext>()

// Get all projects for the tenant (admin/teacher only)
app.get('/', async (c) => {
    try {
        const user = c.get('user')

        if (!user.roles.includes('admin') && !user.roles.includes('teacher')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const projects = await prisma.project.findMany({
            where: {
                course: {
                    tenantId: user.tenantId
                }
            },
            orderBy: [
                { course: { title: 'asc' } },
                { position: 'asc' }
            ],
            include: {
                course: {
                    select: {
                        id: true,
                        title: true
                    }
                },
                _count: {
                    select: {
                        assignments: true
                    }
                }
            }
        })

        return c.json({ projects })
    } catch (error) {
        return handleError(c, error)
    }
})

// Get all projects for a lesson (via lesson -> section -> course)
app.get('/lesson/:lessonId', async (c) => {
    try {
        const user = c.get('user')
        const lessonId = parseId(c.req.param('lessonId'))

        // Get lesson with section and course info
        const lesson = await prisma.lesson.findUnique({
            where: { id: lessonId },
            include: {
                section: {
                    include: {
                        course: {
                            select: {
                                id: true,
                                tenantId: true,
                                title: true
                            }
                        }
                    }
                }
            }
        })

        if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Lesson not found' }, 404)
        }

        const courseId = lesson.section.course.id

        const projects = await prisma.project.findMany({
            where: {
                courseId,
                isActive: true
            },
            orderBy: { position: 'asc' },
            select: {
                id: true,
                title: true,
                description: true,
                passThreshold: true,
                position: true,
                aiCheckEnabled: true,
            }
        })

        return c.json({
            projects,
            courseId,
            courseTitle: lesson.section.course.title
        })
    } catch (error) {
        return handleError(c, error)
    }
})

// Get all projects for a course
app.get('/course/:courseId', async (c) => {
    try {
        const user = c.get('user')
        const courseId = parseId(c.req.param('courseId'))

        // Verify course belongs to tenant
        const course = await prisma.course.findFirst({
            where: { id: courseId, tenantId: user.tenantId }
        })

        if (!course) {
            return c.json({ error: 'Course not found' }, 404)
        }

        const projects = await prisma.project.findMany({
            where: {
                courseId,
                isActive: true
            },
            orderBy: { position: 'asc' },
            select: {
                id: true,
                title: true,
                description: true,
                passThreshold: true,
                position: true,
                aiCheckEnabled: true,
            }
        })

        return c.json({ projects })
    } catch (error) {
        return handleError(c, error)
    }
})

// Get single project with details
app.get('/:projectId', async (c) => {
    try {
        const user = c.get('user')
        const projectId = parseId(c.req.param('projectId'))
        const isStaff = user.roles.includes('admin') || user.roles.includes('teacher')

        const project = await prisma.project.findUnique({
            where: { id: projectId },
            select: {
                id: true,
                courseId: true,
                title: true,
                description: true,
                criterias: true,
                passThreshold: true,
                position: true,
                isActive: true,
                createdAt: true,
                aiCheckEnabled: true,
                aiPrompt: isStaff,
                aiContext: isStaff,
                course: {
                    select: {
                        id: true,
                        title: true,
                        tenantId: true
                    }
                }
            }
        })

        if (!project || project.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Project not found' }, 404)
        }

        return c.json({ project })
    } catch (error) {
        return handleError(c, error)
    }
})

// Create project (admin/teacher only)
app.post('/', async (c) => {
    try {
        const user = c.get('user')
        
        if (!user.roles.includes('admin') && !user.roles.includes('teacher')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const body = await c.req.json()
        const { courseId, title, description, criterias, passThreshold, position, isActive, aiCheckEnabled, aiPrompt, aiContext } = body

        // Verify course belongs to tenant
        const course = await prisma.course.findFirst({
            where: { id: courseId, tenantId: user.tenantId }
        })

        if (!course) {
            return c.json({ error: 'Course not found' }, 404)
        }

        const project = await prisma.project.create({
            data: {
                courseId,
                title,
                description,
                criterias: criterias ?? undefined,
                passThreshold: passThreshold ?? 70,
                position: position ?? 0,
                isActive: isActive ?? true,
                aiCheckEnabled: aiCheckEnabled ?? false,
                aiPrompt: aiPrompt ?? undefined,
                aiContext: aiContext ?? undefined,
            }
        })

        return c.json({ project }, 201)
    } catch (error) {
        return handleError(c, error)
    }
})

// Update project (admin/teacher only)
app.patch('/:projectId', async (c) => {
    try {
        const user = c.get('user')
        
        if (!user.roles.includes('admin') && !user.roles.includes('teacher')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const projectId = parseId(c.req.param('projectId'))
        const body = await c.req.json()

        // Verify project belongs to tenant
        const existing = await prisma.project.findUnique({
            where: { id: projectId },
            include: { course: { select: { tenantId: true } } }
        })

        if (!existing || existing.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Project not found' }, 404)
        }

        const project = await prisma.project.update({
            where: { id: projectId },
            data: {
                title: body.title,
                description: body.description,
                criterias: body.criterias,
                passThreshold: body.passThreshold,
                position: body.position,
                isActive: body.isActive,
                aiCheckEnabled: body.aiCheckEnabled,
                aiPrompt: body.aiPrompt,
                aiContext: body.aiContext,
            }
        })

        return c.json({ project })
    } catch (error) {
        return handleError(c, error)
    }
})

// Delete project (admin only)
app.delete('/:projectId', async (c) => {
    try {
        const user = c.get('user')
        
        if (!user.roles.includes('admin')) {
            return c.json({ error: 'Forbidden' }, 403)
        }

        const projectId = parseId(c.req.param('projectId'))

        // Verify project belongs to tenant
        const existing = await prisma.project.findUnique({
            where: { id: projectId },
            include: { course: { select: { tenantId: true } } }
        })

        if (!existing || existing.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Project not found' }, 404)
        }

        await prisma.project.delete({
            where: { id: projectId }
        })

        return c.json({ success: true })
    } catch (error) {
        return handleError(c, error)
    }
})

export default app
