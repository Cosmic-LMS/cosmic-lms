import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { requireAdmin } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import { parseTenantMetadata, updateTenantMetadata } from '../../lib/metadata'

type SettingsContext = { Variables: { user: UserContext } }

const onboarding = new Hono<SettingsContext>()

// Get onboarding progress for admin (computed from actual data)
onboarding.get('/', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId

    // Get counts in parallel
    const [tenant, professionsCount, coursesCount, lessonsCount, studentsCount] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { schoolName: true, schoolIcon: true, schoolTagline: true, metadata: true }
      }),
      prisma.profession.count({ where: { tenantId } }),
      prisma.course.count({ where: { tenantId } }),
      prisma.lesson.count({
        where: { section: { course: { tenantId } } }
      }),
      // Count students who are NOT also staff members
      prisma.student.count({
        where: {
          tenantId,
          staffProfile: null  // No linked staff record
        }
      })
    ])

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)

    // Check if branding was customized beyond registration defaults
    const brandingCustomized = tenant.schoolIcon !== null ||
                               (tenant.schoolTagline !== null &&
                                tenant.schoolTagline !== '' &&
                                tenant.schoolTagline !== 'Education OS')

    return c.json({
      progress: {
        brandingCustomized,
        professionsCount,
        coursesCount,
        lessonsCount,
        studentsCount,
        isDismissed: metadata.onboardingDismissed ?? false
      }
    })
  } catch (error) {
    console.error('Error fetching onboarding progress:', error)
    return c.json({ error: 'Failed to fetch onboarding progress' }, 500)
  }
})

// Dismiss onboarding checklist (admin only)
onboarding.patch('/dismiss', requireAdmin, async (c) => {
  try {
    const user = c.get('user')

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          onboardingDismissed: true
        })
      }
    })

    return c.json({ success: true })
  } catch (error) {
    console.error('Error dismissing onboarding:', error)
    return c.json({ error: 'Failed to dismiss onboarding' }, 500)
  }
})

export default onboarding
