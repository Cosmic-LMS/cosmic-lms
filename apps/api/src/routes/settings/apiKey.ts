import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { requireAdmin } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import { parseTenantMetadata, updateTenantMetadata } from '../../lib/metadata'
import { rateLimit } from '../../middleware/rateLimit'
import { extractLookupPrefix } from '../../middleware/apiKeyAuth'

type SettingsContext = { Variables: { user: UserContext } }

// Rate limit for API key operations: 5 per hour per IP
const apiKeyRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  messageKey: 'api',
}, 'api-key')

const apiKey = new Hono<SettingsContext>()

// Get API key info (admin only)
apiKey.get('/', requireAdmin, async (c) => {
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

    if (!metadata.apiKey) {
      return c.json({ configured: false })
    }

    return c.json({
      configured: true,
      apiKey: {
        prefix: metadata.apiKey.prefix,
        createdAt: metadata.apiKey.createdAt,
      }
    })
  } catch (error) {
    console.error('Error fetching API key:', error)
    return c.json({ error: 'Failed to fetch API key info' }, 500)
  }
})

// Regenerate API key (admin only, rate limited)
apiKey.post('/regenerate', apiKeyRateLimit, requireAdmin, async (c) => {
  try {
    const { nanoid } = await import('nanoid')
    const bcrypt = await import('bcryptjs')

    const user = c.get('user')

    // Generate new API key: sk_ + 32 random chars
    const key = `sk_${nanoid(32)}`

    // Hash the key for storage
    const hash = await bcrypt.default.hash(key, 10)

    // Create prefix for display: sk_abc...xyz
    const prefix = key.slice(0, 7) + '...' + key.slice(-4)

    // Extract lookup prefix for fast indexed lookup (first 12 chars after sk_)
    const lookupPrefix = extractLookupPrefix(key)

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
          apiKey: {
            hash,
            prefix,
            lookupPrefix,
            createdAt: new Date().toISOString()
          }
        })
      }
    })

    // Return the full key - this is the only time it's shown!
    return c.json({
      message: 'API key generated successfully. Save it now - it will not be shown again.',
      key,
      prefix,
    })
  } catch (error) {
    console.error('Error regenerating API key:', error)
    return c.json({ error: 'Failed to regenerate API key' }, 500)
  }
})

// Delete API key (admin only, rate limited)
apiKey.delete('/', apiKeyRateLimit, requireAdmin, async (c) => {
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

    if (!metadata.apiKey) {
      return c.json({ error: 'No API key configured' }, 404)
    }

    // Remove apiKey from metadata
    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          apiKey: undefined
        })
      }
    })

    return c.json({ message: 'API key deleted successfully' })
  } catch (error) {
    console.error('Error deleting API key:', error)
    return c.json({ error: 'Failed to delete API key' }, 500)
  }
})

export default apiKey
