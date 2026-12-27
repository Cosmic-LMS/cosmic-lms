import { UserContext } from '../../types/hono'
import { prisma } from '../../lib/prisma'

// ============ ACCESS CONTROL HELPERS ============

/**
 * Check if user has admin or teacher access
 */
export function hasAdminAccess(user: UserContext): boolean {
    return user.roles.includes('admin') || user.roles.includes('teacher')
}

/**
 * Check if user is admin only (not teacher)
 */
export function isAdmin(user: UserContext): boolean {
    return user.roles.includes('admin')
}

// ============ FORMATTING HELPERS ============

/**
 * Get display name for a student/user
 */
export function getDisplayName(entity: { firstName?: string | null; lastName?: string | null; email: string }): string {
    if (entity.firstName || entity.lastName) {
        return [entity.firstName, entity.lastName].filter(Boolean).join(' ')
    }
    return entity.email.split('@')[0] ?? entity.email
}

// ============ ID PARSING ============

export function parseId(param: string | undefined) {
    if (!param) {
        throw new Error('ID parameter is required')
    }

    const id = Number(param)
    if (Number.isNaN(id) || id <= 0) {
        throw new Error('ID parameter must be a positive number')
    }

    return id
}

export function handleError(c: any, error: unknown) {
    console.error('[curriculum]', error)
    const message = error instanceof Error ? error.message : 'Internal server error'
    return c.json({ error: message }, message.includes('not found') ? 404 : 500)
}

// Helper to resolve student ID for any user (Student or Staff)
export async function getStudentIdForUser(user: UserContext): Promise<string | null> {
    // First check if user is Staff with linked student profile
    const staff = await prisma.staff.findUnique({
        where: {
            tenantId_email: {
                tenantId: user.tenantId,
                email: user.email
            }
        },
        include: { student: true }
    })

    if (staff) {
        // Staff found - check if they have a linked student profile
        if (staff.studentId && staff.student) {
            return staff.studentId
        }

        // No linked student - find existing or create new
        let student = await prisma.student.findUnique({
            where: {
                tenantId_email: {
                    tenantId: user.tenantId,
                    email: user.email
                }
            }
        })

        if (!student) {
            // Create new student
            student = await prisma.student.create({
                data: {
                    tenantId: user.tenantId,
                    email: user.email,
                    firstName: staff.firstName,
                    lastName: staff.lastName,
                    status: 'active'
                }
            })
        }

        // Link the student to staff
        await prisma.staff.update({
            where: { id: staff.id },
            data: { studentId: student.id }
        })

        return student.id
    }

    // Not staff - check if direct student
    const student = await prisma.student.findUnique({
        where: {
            tenantId_email: {
                tenantId: user.tenantId,
                email: user.email
            }
        }
    })

    if (student) {
        return student.id
    }

    return null
}

// Helper to verify course access
export async function verifyCourseAccess(user: UserContext, courseId: number): Promise<boolean> {
    // Admins and Teachers have full access
    if (user.roles.includes('admin') || user.roles.includes('teacher')) {
        return true
    }

    const studentId = await getStudentIdForUser(user)
    if (!studentId) {
        return false
    }

    const enrollment = await prisma.enrollment.findUnique({
        where: {
            studentId_courseId: {
                studentId,
                courseId
            }
        }
    })

    // Check if enrollment exists and is active or completed
    return !!enrollment && ['active', 'completed'].includes(enrollment.status)
}

// ============ TENANT ISOLATION HELPERS ============

/**
 * Verify a lesson belongs to user's tenant
 * Returns the lesson with course info if valid, null otherwise
 */
export async function verifyLessonTenant(lessonId: number, tenantId: string) {
    const lesson = await prisma.lesson.findUnique({
        where: { id: lessonId },
        include: {
            section: {
                include: {
                    course: {
                        select: { tenantId: true }
                    }
                }
            }
        }
    })

    if (!lesson || lesson.section.course.tenantId !== tenantId) {
        return null
    }

    return lesson
}

/**
 * Verify a course belongs to user's tenant
 */
export async function verifyCourseTenant(courseId: number, tenantId: string) {
    const course = await prisma.course.findFirst({
        where: { id: courseId, tenantId }
    })

    return course
}

/**
 * Verify a section belongs to user's tenant (via course)
 */
export async function verifySectionTenant(sectionId: number, tenantId: string) {
    const section = await prisma.section.findUnique({
        where: { id: sectionId },
        include: {
            course: { select: { tenantId: true, id: true } }
        }
    })

    if (!section || section.course.tenantId !== tenantId) {
        return null
    }

    return section
}

/**
 * Verify a project belongs to user's tenant (via course)
 */
export async function verifyProjectTenant(projectId: number, tenantId: string) {
    const project = await prisma.project.findUnique({
        where: { id: projectId },
        include: {
            course: {
                select: { tenantId: true }
            }
        }
    })

    if (!project || project.course.tenantId !== tenantId) {
        return null
    }

    return project
}

/**
 * Verify an assignment belongs to user's tenant (via project -> course)
 */
export async function verifyAssignmentTenant(assignmentId: string, tenantId: string) {
    const assignment = await prisma.assignment.findUnique({
        where: { id: assignmentId },
        include: {
            project: {
                include: {
                    course: {
                        select: { tenantId: true }
                    }
                }
            }
        }
    })

    if (!assignment || assignment.project.course.tenantId !== tenantId) {
        return null
    }

    return assignment
}
