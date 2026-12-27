import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { requireAdmin } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import { sanitizeString } from '../../lib/validation'
import { parseTenantMetadata, updateTenantMetadata, parseUserMetadata, updateUserMetadata, type SchoolAnnouncement } from '../../lib/metadata'
import {
  validateBody,
  UpdateProfileSchema,
  UpdateBrandingSchema,
} from '../../lib/validation'

type SettingsContext = { Variables: { user: UserContext } }

const profile = new Hono<SettingsContext>()

// ============ USER PROFILE SETTINGS ============

// Get user profile
profile.get('/profile', async (c) => {
  try {
    const user = c.get('user')

    // Try to find in Staff first, then Student
    let dbUser: { firstName: string | null; lastName: string | null; avatarUrl: string | null; metadata: unknown; passwordHash: string | null } | null = await prisma.staff.findUnique({
      where: { id: user.userId },
      select: {
        firstName: true,
        lastName: true,
        avatarUrl: true,
        metadata: true,
        passwordHash: true,
      }
    })

    if (!dbUser) {
      dbUser = await prisma.student.findUnique({
        where: { id: user.userId },
        select: {
          firstName: true,
          lastName: true,
          avatarUrl: true,
          metadata: true,
          passwordHash: true,
        }
      })
    }

    if (!dbUser) {
      return c.json({ error: 'User not found' }, 404)
    }

    return c.json({
      profile: {
        firstName: dbUser.firstName,
        lastName: dbUser.lastName,
        avatarUrl: dbUser.avatarUrl,
        timezone: parseUserMetadata(dbUser.metadata as any).timezone ?? null,
        // Whether the account already has a password. false for OAuth-only
        // accounts → the settings UI shows "set password" instead of "change".
        hasPassword: !!dbUser.passwordHash,
      }
    })
  } catch (error) {
    console.error('Error fetching profile:', error)
    return c.json({ error: 'Failed to fetch profile' }, 500)
  }
})

// Update user profile
profile.patch('/profile', async (c) => {
  try {
    const user = c.get('user')

    // Validate request body with Zod
    const validation = await validateBody(c, UpdateProfileSchema)
    if (!validation.success) {
      return validation.response
    }

    const { firstName: rawFirstName, lastName: rawLastName, avatarUrl: rawAvatarUrl, timezone } = validation.data

    // Sanitize strings (convert empty strings to null for DB)
    const firstName = rawFirstName !== undefined
      ? (rawFirstName ? sanitizeString(rawFirstName, 100) || null : null)
      : undefined
    const lastName = rawLastName !== undefined
      ? (rawLastName ? sanitizeString(rawLastName, 100) || null : null)
      : undefined
    const avatarUrl = rawAvatarUrl !== undefined
      ? (rawAvatarUrl ? sanitizeString(rawAvatarUrl, 500) : null)
      : undefined

    // Try to update Staff first, then Student
    let dbUser = await prisma.staff.findUnique({
      where: { id: user.userId },
      select: { id: true, metadata: true }
    })

    if (dbUser) {
      const updated = await prisma.staff.update({
        where: { id: user.userId },
        data: {
          ...(firstName !== undefined && { firstName }),
          ...(lastName !== undefined && { lastName }),
          ...(avatarUrl !== undefined && { avatarUrl }),
          ...(timezone !== undefined && { metadata: updateUserMetadata(dbUser.metadata as any, { timezone }) })
        },
        select: {
          firstName: true,
          lastName: true,
          avatarUrl: true,
          metadata: true
        }
      })
      return c.json({
        message: 'Profile updated successfully',
        profile: {
          firstName: updated.firstName,
          lastName: updated.lastName,
          avatarUrl: updated.avatarUrl,
          timezone: parseUserMetadata(updated.metadata as any).timezone ?? null
        }
      })
    }

    // Try Student
    const dbStudent = await prisma.student.findUnique({
      where: { id: user.userId },
      select: { id: true, metadata: true }
    })

    if (dbStudent) {
      const updated = await prisma.student.update({
        where: { id: user.userId },
        data: {
          ...(firstName !== undefined && { firstName }),
          ...(lastName !== undefined && { lastName }),
          ...(avatarUrl !== undefined && { avatarUrl }),
          ...(timezone !== undefined && { metadata: updateUserMetadata(dbStudent.metadata as any, { timezone }) })
        },
        select: {
          firstName: true,
          lastName: true,
          avatarUrl: true,
          metadata: true
        }
      })
      return c.json({
        message: 'Profile updated successfully',
        profile: {
          firstName: updated.firstName,
          lastName: updated.lastName,
          avatarUrl: updated.avatarUrl,
          timezone: parseUserMetadata(updated.metadata as any).timezone ?? null
        }
      })
    }

    return c.json({ error: 'User not found' }, 404)
  } catch (error) {
    console.error('Error updating profile:', error)
    return c.json({ error: 'Failed to update profile' }, 500)
  }
})

// ============ SCHOOL BRANDING SETTINGS ============

// Only announcements that haven't ended yet reach the client; the client also
// checks startsAt so a banner scheduled ahead appears on time without a refetch.
function activeAnnouncement(a: SchoolAnnouncement | undefined): SchoolAnnouncement | null {
  if (!a?.id || !a.title || !a.startsAt || !a.endsAt) return null
  const ends = Date.parse(a.endsAt)
  if (Number.isNaN(ends) || ends <= Date.now()) return null
  if (a.ctaUrl && !/^https:\/\//.test(a.ctaUrl)) return null
  return a
}

// Get school branding settings
profile.get('/branding', async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        slug: true,
        schoolName: true,
        schoolTagline: true,
        schoolIcon: true,
        schoolLogo: true,
        metadata: true
      }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)
    const publicRegistrationEnabled = metadata.publicRegistrationEnabled !== false // default true
    const googleOauthEnabled = !!metadata.oauth?.google?.enabled && !!metadata.oauth?.google?.clientId

    return c.json({
      branding: {
        slug: tenant.slug,
        schoolName: tenant.schoolName,
        schoolTagline: tenant.schoolTagline,
        schoolIcon: tenant.schoolIcon,
        schoolLogo: tenant.schoolLogo,
        schoolLogoLight: metadata.schoolLogoLight ?? null,
        publicRegistrationEnabled,
        googleOauthEnabled,
        timezone: metadata.timezone ?? null,
        announcement: activeAnnouncement(metadata.announcement),
      }
    })
  } catch (error) {
    console.error('Error fetching branding settings:', error)
    return c.json({ error: 'Failed to fetch branding settings' }, 500)
  }
})

// Update school branding settings (admin only)
profile.patch('/branding', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId

    // Validate request body with Zod
    const validation = await validateBody(c, UpdateBrandingSchema)
    if (!validation.success) {
      return validation.response
    }

    const { slug, schoolName, schoolTagline, schoolIcon, schoolLogo, schoolLogoLight, timezone } = validation.data

    // If slug is being updated, check if it's available
    if (slug !== undefined) {
      const existingTenant = await prisma.tenant.findFirst({
        where: {
          slug,
          id: { not: tenantId }
        }
      })

      if (existingTenant) {
        return c.json({ error: 'This school ID is already taken' }, 409)
      }
    }

    // Timezone and the light-theme logo live in metadata (no schema columns) — merge them in if provided
    let metadataUpdate: ReturnType<typeof updateTenantMetadata> | undefined
    if (timezone !== undefined || schoolLogoLight !== undefined) {
      const current = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { metadata: true } })
      metadataUpdate = updateTenantMetadata(current?.metadata ?? null, {
        ...(timezone !== undefined && { timezone }),
        ...(schoolLogoLight !== undefined && { schoolLogoLight }),
      })
    }

    const updatedTenant = await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        ...(slug !== undefined && { slug }),
        ...(schoolName !== undefined && { schoolName }),
        ...(schoolTagline !== undefined && { schoolTagline }),
        ...(schoolIcon !== undefined && { schoolIcon }),
        ...(schoolLogo !== undefined && { schoolLogo }),
        ...(metadataUpdate !== undefined && { metadata: metadataUpdate })
      },
      select: {
        slug: true,
        schoolName: true,
        schoolTagline: true,
        schoolIcon: true,
        schoolLogo: true,
        metadata: true
      }
    })

    return c.json({
      message: 'Branding settings updated successfully',
      branding: {
        slug: updatedTenant.slug,
        schoolName: updatedTenant.schoolName,
        schoolTagline: updatedTenant.schoolTagline,
        schoolIcon: updatedTenant.schoolIcon,
        schoolLogo: updatedTenant.schoolLogo,
        schoolLogoLight: parseTenantMetadata(updatedTenant.metadata).schoolLogoLight ?? null,
        timezone: parseTenantMetadata(updatedTenant.metadata).timezone ?? null
      }
    })
  } catch (error) {
    console.error('Error updating branding settings:', error)
    return c.json({ error: 'Failed to update branding settings' }, 500)
  }
})

// ============ PUBLIC REGISTRATION SETTINGS ============

// Get public registration setting
profile.get('/registration', async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)

    return c.json({
      publicRegistrationEnabled: metadata.publicRegistrationEnabled !== false // default true
    })
  } catch (error) {
    console.error('Error fetching registration settings:', error)
    return c.json({ error: 'Failed to fetch registration settings' }, 500)
  }
})

// Update public registration setting (admin only)
profile.patch('/registration', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId

    const body = await c.req.json()
    const { publicRegistrationEnabled } = body

    if (typeof publicRegistrationEnabled !== 'boolean') {
      return c.json({ error: 'publicRegistrationEnabled must be a boolean' }, 400)
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          publicRegistrationEnabled
        })
      }
    })

    return c.json({
      message: 'Registration settings updated successfully',
      publicRegistrationEnabled
    })
  } catch (error) {
    console.error('Error updating registration settings:', error)
    return c.json({ error: 'Failed to update registration settings' }, 500)
  }
})

export default profile
