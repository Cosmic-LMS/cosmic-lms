import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { env } from '../../config/env'
import { validateEmail } from '../../lib/validation'
import { authMiddleware } from '../../middleware/auth'
import { forgetAccountStatus } from '../../lib/account-status'
import { validateBody, UpdateRolesSchema } from '../../lib/validation'
import {
  handleAuthError,
  normalizeEmail,
  getDefaultTenantId,
  type AuthContext,
} from './_helpers'

const roles = new Hono<AuthContext>()

roles.patch('/staff/:email/roles', authMiddleware, async (c) => {
  try {
    const currentUser = c.get('user')

    // Always admin-only. This used to be open to any signed-in user whenever
    // NODE_ENV was not exactly 'production' — and the API image did not set it.
    if (!currentUser || !currentUser.roles.includes('admin')) {
      return c.json({ error: 'Forbidden: Admin role required' }, 403)
    }

    const emailParam = c.req.param('email')

    // Validate request body with Zod
    const validation = await validateBody(c, UpdateRolesSchema)
    if (!validation.success) {
      return validation.response
    }

    const { roles: newRoles } = validation.data

    if (!emailParam) {
      return c.json({ error: 'Email is required' }, 400)
    }

    const normalizedEmailValue = normalizeEmail(emailParam)

    if (!validateEmail(normalizedEmailValue)) {
      return c.json({ error: 'Invalid email format' }, 400)
    }

    // Use tenantId from current user context
    const tenantId = currentUser.tenantId

    const staff = await prisma.staff.findUnique({
      where: {
        tenantId_email: {
          tenantId,
          email: normalizedEmailValue
        }
      }
    })

    if (!staff) {
      return c.json({ error: 'Staff not found' }, 404)
    }

    const updatedStaff = await prisma.staff.update({
      where: {
        tenantId_email: {
          tenantId,
          email: normalizedEmailValue
        }
      },
      data: {
        roles: newRoles as ('student' | 'teacher' | 'admin')[]
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        roles: true,
      }
    })

    forgetAccountStatus(updatedStaff.id, 'staff')

    return c.json({
      message: 'Staff roles updated successfully',
      user: {
        ...updatedStaff,
        roles: updatedStaff.roles.map(r => r.toString())
      }
    })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

// Unauthenticated cleanup helper for the integration test suite only. Enabled
// solely when NODE_ENV is exactly 'test' (tests/setup.ts) — an unset or
// misspelled NODE_ENV must not expose anonymous account deletion.
roles.delete('/staff/:email', async (c) => {
  if (env.NODE_ENV !== 'test') {
    return c.json({ error: 'Not found' }, 404)
  }

  try {
    const emailParam = c.req.param('email')

    // Use default tenant for dev endpoint
    const tenantId = await getDefaultTenantId()

    if (!emailParam) {
      return c.json({ error: 'Email is required' }, 400)
    }

    const normalizedEmailValue = normalizeEmail(emailParam)

    if (!validateEmail(normalizedEmailValue)) {
      return c.json({ error: 'Invalid email format' }, 400)
    }

    const staff = await prisma.staff.findUnique({
      where: {
        tenantId_email: {
          tenantId,
          email: normalizedEmailValue
        }
      }
    })

    if (!staff) {
      return c.json({ error: 'Staff not found' }, 404)
    }

    await prisma.staff.delete({
      where: {
        tenantId_email: {
          tenantId,
          email: normalizedEmailValue
        }
      }
    })

    return c.json({ message: 'Staff deleted successfully' })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

export default roles
