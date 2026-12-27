import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { handleAuthError, type AuthContext } from './_helpers'

const system = new Hono<AuthContext>()

// Check system status (e.g. if any staff exists)
system.get('/system-status', async (c) => {
  try {
    const staffCount = await prisma.staff.count()
    return c.json({
      isStaffRegistered: staffCount > 0
    })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

export default system
