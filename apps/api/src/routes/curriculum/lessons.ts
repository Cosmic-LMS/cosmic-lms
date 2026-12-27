import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import { getStudentIdForUser, handleError, parseId, verifyCourseAccess } from './utils'
import { recordActivity } from './momentum'

type AuthContext = { Variables: { user: UserContext } }

const app = new Hono<AuthContext>()

// Resolve lesson by course slug + lesson slug -> { lessonId, courseSlug, lessonSlug }
app.get('/resolve/:courseSlug/:lessonSlug', async (c) => {
    try {
        const user = c.get('user')
        const courseSlug = c.req.param('courseSlug')
        const lessonSlug = c.req.param('lessonSlug')

        const lesson = await prisma.lesson.findFirst({
            where: {
                slug: lessonSlug,
                section: {
                    course: {
                        slug: courseSlug,
                        tenantId: user.tenantId,
                    },
                },
            },
            select: { id: true, slug: true, section: { select: { course: { select: { slug: true } } } } },
        })

        if (!lesson) {
            return c.json({ error: 'Lesson not found' }, 404)
        }

        return c.json({
            lessonId: lesson.id,
            courseSlug: lesson.section.course.slug,
            lessonSlug: lesson.slug,
        })
    } catch (error) {
        return handleError(c, error)
    }
})

// Lightweight endpoint: lesson ID -> { courseSlug, lessonSlug }
// Used for redirecting old /lesson/:id URLs to new slug-based URLs
app.get('/:lessonId/slugs', async (c) => {
    try {
        const user = c.get('user')
        const lessonId = parseId(c.req.param('lessonId'))

        const lesson = await prisma.lesson.findUnique({
            where: { id: lessonId },
            select: {
                slug: true,
                section: { select: { course: { select: { slug: true, tenantId: true } } } },
            },
        })

        if (!lesson || !lesson.slug || lesson.section.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Slugs not available' }, 404)
        }

        return c.json({
            courseSlug: lesson.section.course.slug,
            lessonSlug: lesson.slug,
        })
    } catch (error) {
        return handleError(c, error)
    }
})

// Lightweight endpoint: lesson ID -> title/course/section, nothing else.
// generateMetadata only needs the title, so it must not go through /content —
// that one loads every content block and runs an enrollment check per page view.
// Titles are already public (see /public/meta/lesson), so tenant scoping is enough.
app.get('/:lessonId/meta', async (c) => {
    try {
        const user = c.get('user')
        const lessonId = parseId(c.req.param('lessonId'))

        const lesson = await prisma.lesson.findUnique({
            where: { id: lessonId },
            select: {
                id: true,
                title: true,
                section: {
                    select: {
                        title: true,
                        course: { select: { title: true, tenantId: true } },
                    },
                },
            },
        })

        if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Lesson not found' }, 404)
        }

        return c.json({
            lesson: {
                id: lesson.id,
                title: lesson.title,
                sectionTitle: lesson.section.title,
                courseTitle: lesson.section.course.title,
            },
        })
    } catch (error) {
        return handleError(c, error)
    }
})

app.get('/:lessonId', async (c) => {
    try {
        const user = c.get('user')
        const lessonId = parseId(c.req.param('lessonId'))
        const lesson = await prisma.lesson.findUnique({
            where: { id: lessonId },
            include: {
                section: {
                    include: {
                        course: {
                            include: { profession: true },
                        },
                    },
                },
            },
        })

        if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Lesson not found' }, 404)
        }

        // Check access
        const hasAccess = await verifyCourseAccess(user, lesson.section.courseId)
        if (!hasAccess) {
            return c.json({ error: 'You are not enrolled in this course' }, 403)
        }

        return c.json({ lesson })
    } catch (error) {
        return handleError(c, error)
    }
})

app.get('/:lessonId/course-structure', async (c) => {
    try {
        const user = c.get('user')
        const lessonId = parseId(c.req.param('lessonId'))
        const lesson = await prisma.lesson.findUnique({
            where: { id: lessonId },
            include: {
                section: {
                    include: {
                        course: true,
                    },
                },
            },
        })

        if (!lesson || !lesson.section || lesson.section.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Lesson not found' }, 404)
        }

        // Check access
        const hasAccess = await verifyCourseAccess(user, lesson.section.courseId)
        if (!hasAccess) {
            return c.json({ error: 'You are not enrolled in this course' }, 403)
        }

        const courseId = lesson.section.courseId
        // Slim payload: the sidebar only needs ids/titles/duration/slug.
        // Skipping lesson.transcript / videoMeta / videoUrl drops the response
        // from ~645 KB to ~15 KB on a typical course.
        const sections = await prisma.section.findMany({
            where: { courseId },
            orderBy: { position: 'asc' },
            select: {
                id: true,
                title: true,
                isActive: true,
                lessons: {
                    orderBy: { position: 'asc' },
                    select: {
                        id: true,
                        title: true,
                        slug: true,
                        type: true,
                        durationSec: true,
                        isActive: true,
                    },
                },
            },
        })

        // Calculate progress if user is student (or staff treated as student)
        let progressMap: Record<number, any> = {}
        try {
            const studentId = await getStudentIdForUser(user)
            if (studentId) {
                const progress = await prisma.userProgress.findMany({
                    where: {
                        studentId,
                        lesson: {
                            section: {
                                courseId
                            }
                        }
                    }
                })
                progress.forEach(p => {
                    progressMap[p.lessonId] = {
                        status: p.status,
                        completedAt: p.completedAt
                    }
                })
            }
        } catch (e) {
            console.warn('Failed to fetch progress for course structure:', e)
        }

        // Enrich lessons with progress
        const enrichedSections = sections.map(section => ({
            ...section,
            lessons: section.lessons.map(lesson => ({
                ...lesson,
                isCompleted: progressMap[lesson.id]?.status === 'completed',
                progress: progressMap[lesson.id] || null
            }))
        }))

        return c.json({
            course: {
                id: lesson.section.course.id,
                title: lesson.section.course.title,
                slug: lesson.section.course.slug,
                tenantId: lesson.section.course.tenantId,
                professionId: lesson.section.course.professionId,
            },
            sections: enrichedSections,
            currentLessonId: lessonId,
        })
    } catch (error) {
        return handleError(c, error)
    }
})

app.get('/:lessonId/content', async (c) => {
    try {
        const user = c.get('user')
        const lessonId = parseId(c.req.param('lessonId'))
        const lesson = await prisma.lesson.findUnique({
            where: { id: lessonId },
            include: {
                section: {
                    include: {
                        course: true,
                    },
                },
                contentBlocks: {
                    // createdAt breaks position ties: duplicate positions exist in
                    // real content, and without it Postgres picks an arbitrary order,
                    // so a code block can render before the text introducing it.
                    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }]
                }
            },
        })

        if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Lesson not found' }, 404)
        }

        // Check access — without this the whole lesson body (video, text, tests)
        // leaks to any authenticated user of the tenant, enrolled or not.
        const hasAccess = await verifyCourseAccess(user, lesson.section.courseId)
        if (!hasAccess) {
            return c.json({ error: 'You are not enrolled in this course' }, 403)
        }

        // Resolve shared block references for student view (tenant-scoped)
        const rawBlocks = lesson.contentBlocks
        const sourceIds = rawBlocks
            .filter((b: any) => b.sharing?.sourceId)
            .map((b: any) => (b.sharing as any).sourceId)

        const sources = sourceIds.length > 0
            ? await prisma.contentBlock.findMany({
                where: {
                    id: { in: sourceIds },
                    lesson: { section: { course: { tenantId: user.tenantId } } },
                },
              })
            : []
        const sourceMap = Object.fromEntries(sources.map((s) => [s.id, s]))

        const contentBlocks = rawBlocks.map((block: any) => {
            const source = block.sharing?.sourceId ? sourceMap[(block.sharing as any).sourceId] : null
            // Strip sharing from student response, resolve content from source
            const { sharing, ...rest } = block
            return {
                ...rest,
                type: source?.type ?? rest.type,
                content: source?.content ?? rest.content,
                mediaUrl: source?.mediaUrl ?? rest.mediaUrl,
            }
        })

        return c.json({
            contentBlocks,
            lesson: {
                id: lesson.id,
                title: lesson.title,
                slug: lesson.slug,
                type: lesson.type,
                videoUrl: lesson.videoUrl,
                videoMeta: lesson.videoMeta,
                durationSec: lesson.durationSec,
                hasTranscript: !!(lesson.transcript as any)?.segments?.length,
            }
        })
    } catch (error) {
        return handleError(c, error)
    }
})

app.post('/:lessonId/progress', async (c) => {
    try {
        const user = c.get('user')
        const lessonId = parseId(c.req.param('lessonId'))
        const body = await c.req.json()
        const { status, customInfo } = body

        const studentId = await getStudentIdForUser(user)
        if (!studentId) {
            return c.json({ error: 'Student profile required' }, 400)
        }

        // Verify lesson exists and belongs to tenant
        const lesson = await prisma.lesson.findUnique({
            where: { id: lessonId },
            include: { section: { include: { course: true } } }
        })

        if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Lesson not found' }, 404)
        }

        // Verify the student is enrolled in the course
        const existingEnrollment = await prisma.enrollment.findUnique({
            where: {
                studentId_courseId: {
                    studentId,
                    courseId: lesson.section.courseId
                }
            }
        })

        if (!existingEnrollment || !['active', 'completed'].includes(existingEnrollment.status)) {
            // Allow staff to auto-enroll (for previewing courses), but not regular students
            const isStaff = user.roles.includes('admin') || user.roles.includes('teacher')
            if (!isStaff) {
                return c.json({ error: 'You are not enrolled in this course' }, 403)
            }
            // Auto-enroll staff shadow profiles
            if (!existingEnrollment) {
                await prisma.enrollment.create({
                    data: {
                        studentId,
                        courseId: lesson.section.courseId,
                        status: 'active',
                        startedAt: new Date()
                    }
                })
            }
        }

        // Read prior status so momentum is only awarded on the FIRST completion.
        // Otherwise a student could reset a finished lesson and re-complete it to farm drive points.
        const priorProgress = await prisma.userProgress.findUnique({
            where: {
                studentId_lessonId: {
                    studentId,
                    lessonId
                }
            },
            select: { status: true }
        })
        const wasAlreadyCompleted = priorProgress?.status === 'completed'

        const progress = await prisma.userProgress.upsert({
            where: {
                studentId_lessonId: {
                    studentId,
                    lessonId
                }
            },
            update: {
                status: status || undefined,
                lastAccessed: new Date(),
                completedAt: status === 'completed' ? new Date() : undefined,
                customInfo: customInfo || undefined
            },
            create: {
                studentId,
                lessonId,
                status: status || 'not_started',
                lastAccessed: new Date(),
                completedAt: status === 'completed' ? new Date() : undefined,
                customInfo: customInfo || undefined
            }
        })

        // Record momentum activity (fire-and-forget, only on the first completion)
        if (status === 'completed' && !wasAlreadyCompleted) {
            recordActivity(studentId, 'lesson_completed').catch((err) => {
                console.error('[momentum] Failed to record activity:', err)
            })
        }

        // Auto-complete enrollment when all lessons in the course are completed
        if (status === 'completed') {
            const courseId = lesson.section.courseId

            // Single query: check if any active lesson in this course is NOT completed by the student
            const incompleteLessonExists = await prisma.lesson.findFirst({
                where: {
                    isActive: true,
                    section: {
                        courseId,
                        isActive: true,
                    },
                    NOT: {
                        progress: {
                            some: {
                                studentId,
                                status: 'completed',
                            }
                        }
                    }
                },
                select: { id: true }
            })

            if (!incompleteLessonExists) {
                await prisma.enrollment.updateMany({
                    where: {
                        studentId,
                        courseId,
                        status: 'active',
                    },
                    data: {
                        status: 'completed',
                        completedAt: new Date(),
                    }
                })
            }
        }

        return c.json({ progress })
    } catch (error) {
        return handleError(c, error)
    }
})

app.get('/:lessonId/progress', async (c) => {
    try {
        const user = c.get('user')
        const lessonId = parseId(c.req.param('lessonId'))

        // Verify lesson exists and belongs to tenant
        const lesson = await prisma.lesson.findUnique({
            where: { id: lessonId },
            include: { section: { include: { course: true } } }
        })

        if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Lesson not found' }, 404)
        }

        const studentId = await getStudentIdForUser(user)
        if (!studentId) {
            return c.json({ progress: null })
        }

        const progress = await prisma.userProgress.findUnique({
            where: {
                studentId_lessonId: {
                    studentId,
                    lessonId
                }
            }
        })

        return c.json({ progress })
    } catch (error) {
        return handleError(c, error)
    }
})

app.delete('/:lessonId/progress', async (c) => {
    try {
        const user = c.get('user')
        const lessonId = parseId(c.req.param('lessonId'))

        const studentId = await getStudentIdForUser(user)
        if (!studentId) {
            return c.json({ error: 'Student profile required' }, 400)
        }

        // Verify lesson exists and belongs to tenant
        const lesson = await prisma.lesson.findUnique({
            where: { id: lessonId },
            include: { section: { include: { course: true } } }
        })

        if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Lesson not found' }, 404)
        }

        // Delete progress record
        await prisma.userProgress.deleteMany({
            where: {
                studentId,
                lessonId
            }
        })

        return c.json({ success: true })
    } catch (error) {
        return handleError(c, error)
    }
})

app.get('/:lessonId/relationships', async (c) => {
    try {
        const user = c.get('user')
        const lessonId = parseId(c.req.param('lessonId'))

        // Verify lesson exists and belongs to tenant
        const lesson = await prisma.lesson.findUnique({
            where: { id: lessonId },
            include: { section: { include: { course: true } } }
        })

        if (!lesson || lesson.section.course.tenantId !== user.tenantId) {
            return c.json({ error: 'Lesson not found' }, 404)
        }

        // Check access
        const hasAccess = await verifyCourseAccess(user, lesson.section.courseId)
        if (!hasAccess) {
            return c.json({ error: 'You are not enrolled in this course' }, 403)
        }

        const isStaff = user.roles.includes('admin') || user.roles.includes('teacher')

        // Get all relationships in one query (both incoming and outgoing)
        const allRelationships = await prisma.lessonRelationship.findMany({
            where: {
                OR: [
                    { targetLessonId: lessonId },
                    { sourceLessonId: lessonId }
                ]
            },
            include: {
                sourceLesson: { select: { id: true, title: true, slug: true, isActive: true, section: { select: { course: { select: { id: true, title: true, slug: true } } } } } },
                targetLesson: { select: { id: true, title: true, slug: true, isActive: true, section: { select: { course: { select: { id: true, title: true, slug: true } } } } } }
            }
        })

        // Split into incoming and outgoing, filtering inactive lessons for students
        const incoming = allRelationships.filter(r =>
            r.targetLessonId === lessonId && (isStaff || r.sourceLesson.isActive)
        )
        const outgoing = allRelationships.filter(r =>
            r.sourceLessonId === lessonId && (isStaff || r.targetLesson.isActive)
        )

        // Collect all related lesson IDs for progress lookup
        const relatedLessonIds = [
            ...incoming.map(r => r.sourceLessonId),
            ...outgoing.map(r => r.targetLessonId)
        ]

        // Related lessons may live in other courses (e.g. the "next course" link at
        // the end of a course). Flag the ones the user cannot open so the UI can
        // render them as locked instead of dead links into a 403.
        const relatedCourseIds = Array.from(new Set([
            ...incoming.map(r => r.sourceLesson.section?.course?.id),
            ...outgoing.map(r => r.targetLesson.section?.course?.id),
        ].filter((id): id is number => typeof id === 'number')))

        let accessibleCourseIds = new Set<number>()
        if (isStaff) {
            accessibleCourseIds = new Set(relatedCourseIds)
        } else if (relatedCourseIds.length > 0) {
            const studentId = await getStudentIdForUser(user)
            if (studentId) {
                const enrollments = await prisma.enrollment.findMany({
                    where: {
                        studentId,
                        courseId: { in: relatedCourseIds },
                        status: { in: ['active', 'completed'] },
                    },
                    select: { courseId: true },
                })
                accessibleCourseIds = new Set(enrollments.map(e => e.courseId))
            }
        }

        let progressMap: Record<number, boolean> = {}
        if (relatedLessonIds.length > 0) {
            try {
                const studentId = await getStudentIdForUser(user)
                if (studentId) {
                    const progress = await prisma.userProgress.findMany({
                        where: {
                            studentId,
                            lessonId: { in: relatedLessonIds },
                            status: 'completed'
                        }
                    })
                    progress.forEach(p => {
                        progressMap[p.lessonId] = true
                    })
                }
            } catch (e) {
                console.warn('Failed to fetch progress for relationships:', e)
            }
        }

        return c.json({
            incoming: incoming.map(r => ({
                lessonId: r.sourceLessonId,
                lessonTitle: r.sourceLesson.title,
                lessonSlug: r.sourceLesson.slug,
                relationshipType: r.relationshipType,
                isCompleted: progressMap[r.sourceLessonId] || false,
                courseId: r.sourceLesson.section?.course?.id,
                courseTitle: r.sourceLesson.section?.course?.title,
                courseSlug: r.sourceLesson.section?.course?.slug,
                hasAccess: accessibleCourseIds.has(r.sourceLesson.section?.course?.id as number),
            })),
            outgoing: outgoing.map(r => ({
                lessonId: r.targetLessonId,
                lessonTitle: r.targetLesson.title,
                lessonSlug: r.targetLesson.slug,
                relationshipType: r.relationshipType,
                isCompleted: progressMap[r.targetLessonId] || false,
                courseId: r.targetLesson.section?.course?.id,
                courseTitle: r.targetLesson.section?.course?.title,
                courseSlug: r.targetLesson.section?.course?.slug,
                hasAccess: accessibleCourseIds.has(r.targetLesson.section?.course?.id as number),
            }))
        })
    } catch (error) {
        return handleError(c, error)
    }
})

export default app
