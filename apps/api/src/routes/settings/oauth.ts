import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { requireAdmin } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import { parseTenantMetadata, updateTenantMetadata } from '../../lib/metadata'
import { encrypt } from '../../lib/encryption'
import { env } from '../../config/env'
import { z } from 'zod'
import { validateBody } from '../../lib/validation'

const getRedirectUri = () => `${env.APP_URL}/api/auth/google/callback`

type SettingsContext = { Variables: { user: UserContext } }

const oauth = new Hono<SettingsContext>()

const UpdateGoogleOAuthSchema = z.object({
  clientId: z.string().min(1, 'Client ID is required'),
  clientSecret: z.string().optional(), // optional when updating existing config
  enabled: z.boolean(),
})

// Get Google OAuth configuration
oauth.get('/oauth/google', requireAdmin, async (c) => {
  try {
    const user = c.get('user')

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)

    if (!metadata.oauth?.google) {
      return c.json({ configured: false, redirectUri: getRedirectUri() })
    }

    return c.json({
      configured: true,
      google: {
        clientId: metadata.oauth.google.clientId,
        enabled: metadata.oauth.google.enabled,
      },
      redirectUri: getRedirectUri(),
    })
  } catch (error) {
    console.error('Error fetching OAuth config:', error)
    return c.json({ error: 'Failed to fetch OAuth configuration' }, 500)
  }
})

// Update Google OAuth configuration
oauth.post('/oauth/google', requireAdmin, async (c) => {
  try {
    if (!env.ENCRYPTION_KEY) {
      return c.json({ error: 'ENCRYPTION_KEY not configured on server' }, 500)
    }

    const validation = await validateBody(c, UpdateGoogleOAuthSchema)
    if (!validation.success) {
      return validation.response
    }

    const { clientId, clientSecret, enabled } = validation.data
    const user = c.get('user')

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)
    const existingSecret = metadata.oauth?.google?.clientSecret

    // Require secret on first setup, optional on update (keeps existing)
    if (!clientSecret && !existingSecret) {
      return c.json({ error: 'Client Secret is required' }, 400)
    }

    const encryptedSecret = clientSecret
      ? encrypt(clientSecret, env.ENCRYPTION_KEY)
      : existingSecret!

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          oauth: {
            google: {
              clientId,
              clientSecret: encryptedSecret,
              enabled,
            }
          }
        })
      }
    })

    return c.json({
      message: 'Google OAuth configuration saved successfully',
      google: { clientId, enabled }
    })
  } catch (error) {
    console.error('Error updating OAuth config:', error)
    return c.json({ error: 'Failed to update OAuth configuration' }, 500)
  }
})

// Delete Google OAuth configuration
oauth.delete('/oauth/google', requireAdmin, async (c) => {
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
          oauth: undefined
        })
      }
    })

    return c.json({ message: 'Google OAuth configuration deleted successfully' })
  } catch (error) {
    console.error('Error deleting OAuth config:', error)
    return c.json({ error: 'Failed to delete OAuth configuration' }, 500)
  }
})

export default oauth
