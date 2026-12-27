import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { forgetAccountStatus } from '../../lib/account-status'
import { requireAdmin } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import { validateBody, UpdateRolesSchema } from '../../lib/validation'

type SettingsContext = { Variables: { user: UserContext } }

const team = new Hono<SettingsContext>()

// Search students to add as staff (admin only)
team.get('/search-students', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId
    const query = c.req.query('q') || ''

    if (query.length < 2) {
      return c.json({ students: [] })
    }

    // Find students that are NOT already staff
    const existingStaffEmails = await prisma.staff.findMany({
      where: { tenantId },
      select: { email: true }
    })
    const staffEmailSet = new Set(existingStaffEmails.map(s => s.email))

    const students = await prisma.student.findMany({
      where: {
        tenantId,
        OR: [
          { email: { contains: query, mode: 'insensitive' } },
          { firstName: { contains: query, mode: 'insensitive' } },
          { lastName: { contains: query, mode: 'insensitive' } },
        ]
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
      },
      take: 10
    })

    // Filter out students who are already staff
    const availableStudents = students.filter(s => !staffEmailSet.has(s.email))

    return c.json({ students: availableStudents })
  } catch (error) {
    console.error('Error searching students:', error)
    return c.json({ error: 'Failed to search students' }, 500)
  }
})

// Add student as staff member (admin only)
team.post('/', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId
    const { studentId, roles } = await c.req.json()

    if (!studentId) {
      return c.json({ error: 'studentId is required' }, 400)
    }

    // Validate roles
    const validRoles = ['student', 'teacher', 'admin'] as const
    let requestedRoles = (roles || ['teacher']).filter((r: string) => validRoles.includes(r as typeof validRoles[number]))
    if (requestedRoles.length === 0) {
      requestedRoles = ['teacher']
    }

    // Find student
    const student = await prisma.student.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        passwordHash: true,
        avatarUrl: true,
        tenantId: true,
      }
    })

    if (!student || student.tenantId !== tenantId) {
      return c.json({ error: 'Student not found' }, 404)
    }

    // Check if staff already exists for this email
    const existingStaff = await prisma.staff.findFirst({
      where: { tenantId, email: student.email }
    })

    if (existingStaff) {
      return c.json({ error: 'This user is already a staff member' }, 400)
    }

    // Create staff from student
    const newStaff = await prisma.staff.create({
      data: {
        email: student.email,
        passwordHash: student.passwordHash || '',
        firstName: student.firstName,
        lastName: student.lastName,
        avatarUrl: student.avatarUrl,
        roles: requestedRoles,
        tenantId,
        studentId: student.id,
        isActive: true,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        roles: true,
        isActive: true,
        createdAt: true,
        lastLoginAt: true,
        avatarUrl: true,
      }
    })

    return c.json({
      message: 'Staff member created successfully',
      staff: newStaff
    }, 201)
  } catch (error) {
    console.error('Error creating staff:', error)
    return c.json({ error: 'Failed to create staff member' }, 500)
  }
})

// Get all staff members for tenant (admin only)
team.get('/', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId

    const staffRows = await prisma.staff.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        roles: true,
        isActive: true,
        createdAt: true,
        lastLoginAt: true,
        avatarUrl: true,
        metadata: true,
      }
    })

    const staff = staffRows.map(s => {
      const meta = (s.metadata && typeof s.metadata === 'object' && !Array.isArray(s.metadata)) ? s.metadata as Record<string, unknown> : {}
      return {
        id: s.id,
        email: s.email,
        firstName: s.firstName,
        lastName: s.lastName,
        roles: s.roles,
        isActive: s.isActive,
        createdAt: s.createdAt,
        lastLoginAt: s.lastLoginAt,
        avatarUrl: s.avatarUrl,
        reviewCourseIds: Array.isArray(meta.reviewCourseIds) ? meta.reviewCourseIds : [],
      }
    })

    return c.json({ staff })
  } catch (error) {
    console.error('Error fetching staff:', error)
    return c.json({ error: 'Failed to fetch staff' }, 500)
  }
})

// Update staff member roles (admin only)
team.patch('/:staffId/roles', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId
    const staffId = c.req.param('staffId')

    // Validate request body
    const validation = await validateBody(c, UpdateRolesSchema)
    if (!validation.success) {
      return validation.response
    }

    const { roles } = validation.data

    // Find staff member
    const staff = await prisma.staff.findUnique({
      where: { id: staffId },
      select: { id: true, tenantId: true, email: true }
    })

    if (!staff || staff.tenantId !== tenantId) {
      return c.json({ error: 'Staff member not found' }, 404)
    }

    // Prevent removing own admin role
    if (staff.id === user.userId && !roles.includes('admin')) {
      return c.json({ error: 'Cannot remove your own admin role' }, 400)
    }

    // Update roles
    const updated = await prisma.staff.update({
      where: { id: staffId },
      data: { roles },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        roles: true,
        isActive: true,
        createdAt: true,
        lastLoginAt: true,
        avatarUrl: true,
      }
    })
    // Roles are read from the DB per request (cached); apply now on this instance
    forgetAccountStatus(staffId, 'staff')

    return c.json({
      message: 'Roles updated successfully',
      staff: updated
    })
  } catch (error) {
    console.error('Error updating staff roles:', error)
    return c.json({ error: 'Failed to update roles' }, 500)
  }
})

// Update review course restrictions for staff member (admin only)
team.put('/:staffId/review-courses', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId
    const staffId = c.req.param('staffId')
    const { courseIds } = await c.req.json()

    if (!Array.isArray(courseIds) || !courseIds.every((id: unknown) => typeof id === 'number')) {
      return c.json({ error: 'courseIds must be an array of numbers' }, 400)
    }

    // Find staff member
    const staff = await prisma.staff.findUnique({
      where: { id: staffId },
      select: { id: true, tenantId: true, metadata: true }
    })

    if (!staff || staff.tenantId !== tenantId) {
      return c.json({ error: 'Staff member not found' }, 404)
    }

    const existingMeta = (staff.metadata && typeof staff.metadata === 'object' && !Array.isArray(staff.metadata))
      ? staff.metadata as Record<string, unknown>
      : {}

    await prisma.staff.update({
      where: { id: staffId },
      data: {
        metadata: { ...existingMeta, reviewCourseIds: courseIds }
      }
    })

    return c.json({ message: 'Review courses updated', reviewCourseIds: courseIds })
  } catch (error) {
    console.error('Error updating review courses:', error)
    return c.json({ error: 'Failed to update review courses' }, 500)
  }
})

// Toggle staff member active status (admin only)
team.patch('/:staffId/status', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId
    const staffId = c.req.param('staffId')
    const { isActive } = await c.req.json()

    if (typeof isActive !== 'boolean') {
      return c.json({ error: 'isActive must be a boolean' }, 400)
    }

    // Find staff member
    const staff = await prisma.staff.findUnique({
      where: { id: staffId },
      select: { id: true, tenantId: true }
    })

    if (!staff || staff.tenantId !== tenantId) {
      return c.json({ error: 'Staff member not found' }, 404)
    }

    // Prevent deactivating yourself
    if (staff.id === user.userId && !isActive) {
      return c.json({ error: 'Cannot deactivate your own account' }, 400)
    }

    // Update status
    const updated = await prisma.staff.update({
      where: { id: staffId },
      data: { isActive },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        roles: true,
        isActive: true,
        createdAt: true,
        lastLoginAt: true,
        avatarUrl: true,
      }
    })

    forgetAccountStatus(staffId, 'staff')

    return c.json({
      message: isActive ? 'Staff member activated' : 'Staff member deactivated',
      staff: updated
    })
  } catch (error) {
    console.error('Error updating staff status:', error)
    return c.json({ error: 'Failed to update status' }, 500)
  }
})

// Delete staff member (admin only)
team.delete('/:staffId', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId
    const staffId = c.req.param('staffId')

    // Find staff member
    const staff = await prisma.staff.findUnique({
      where: { id: staffId },
      select: { id: true, tenantId: true }
    })

    if (!staff || staff.tenantId !== tenantId) {
      return c.json({ error: 'Staff member not found' }, 404)
    }

    // Prevent deleting yourself
    if (staff.id === user.userId) {
      return c.json({ error: 'Cannot delete your own account' }, 400)
    }

    // Delete staff member
    await prisma.staff.delete({
      where: { id: staffId }
    })
    forgetAccountStatus(staffId, 'staff')

    return c.json({ message: 'Staff member deleted successfully' })
  } catch (error) {
    console.error('Error deleting staff:', error)
    return c.json({ error: 'Failed to delete staff member' }, 500)
  }
})

export default team
