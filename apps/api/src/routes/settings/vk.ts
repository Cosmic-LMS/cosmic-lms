/**
 * Admin settings for the VK community integration (support chat channel).
 *
 * The community token is stored encrypted in tenant metadata — same handling as
 * the Telegram bot tokens. VK's Callback API is configured on VK's side, so all
 * we do here is hold the credentials and hand back the callback URL to paste.
 */

import { Hono, type Context } from 'hono'
import { prisma } from '../../lib/prisma'
import { requireAdmin } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import { parseTenantMetadata, updateTenantMetadata } from '../../lib/metadata'
import { encrypt } from '../../lib/encryption'
import { env } from '../../config/env'

type SettingsContext = { Variables: { user: UserContext } }

const vk = new Hono<SettingsContext>()

function apiOrigin(c: Context): string {
  const forwardedProto = c.req.header('x-forwarded-proto')
  const forwardedHost = c.req.header('x-forwarded-host')
  if (forwardedProto && forwardedHost) return `${forwardedProto}://${forwardedHost}`
  return new URL(c.req.url).origin
}

// Current VK integration status + the callback URL to register on VK
vk.get('/', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })
    if (!tenant) return c.json({ error: 'Tenant not found' }, 404)

    const config = parseTenantMetadata(tenant.metadata).vk
    return c.json({
      configured: !!config?.groupToken,
      groupId: config?.groupId ?? null,
      hasSecret: !!config?.secret,
      hasConfirmationString: !!config?.confirmationString,
      callbackUrl: `${apiOrigin(c)}/webhook/vk/${user.tenantId}`,
    })
  } catch (error) {
    console.error('Error fetching VK config:', error)
    return c.json({ error: 'Failed to fetch VK configuration' }, 500)
  }
})

// Save VK community credentials
vk.post('/', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()
    const { groupToken, groupId, confirmationString, secret } = body as {
      groupToken?: string
      groupId?: number
      confirmationString?: string
      secret?: string
    }

    if (!groupToken || typeof groupToken !== 'string' || !groupToken.trim()) {
      return c.json({ error: 'Group token is required' }, 400)
    }
    if (!env.ENCRYPTION_KEY) {
      return c.json({ error: 'ENCRYPTION_KEY not configured on server' }, 500)
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })
    if (!tenant) return c.json({ error: 'Tenant not found' }, 404)

    // Keep whatever the admin didn't re-send (e.g. saving a new secret alone)
    const existing = parseTenantMetadata(tenant.metadata).vk

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          vk: {
            groupToken: encrypt(groupToken.trim(), env.ENCRYPTION_KEY),
            groupId: groupId ?? existing?.groupId,
            confirmationString: confirmationString?.trim() || existing?.confirmationString,
            secret: secret?.trim() || existing?.secret,
          },
        }),
      },
    })

    return c.json({
      message: 'VK integration configured successfully',
      callbackUrl: `${apiOrigin(c)}/webhook/vk/${user.tenantId}`,
    })
  } catch (error) {
    console.error('Error saving VK config:', error)
    return c.json({ error: 'Failed to save VK configuration' }, 500)
  }
})

// Remove VK integration
vk.delete('/', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })
    if (!tenant) return c.json({ error: 'Tenant not found' }, 404)

    const metadata = parseTenantMetadata(tenant.metadata)
    delete metadata.vk

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: { metadata: metadata as any },
    })

    return c.json({ message: 'VK integration removed' })
  } catch (error) {
    console.error('Error deleting VK config:', error)
    return c.json({ error: 'Failed to delete VK configuration' }, 500)
  }
})

export default vk
