import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { requireAdmin } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import { parseTenantMetadata, updateTenantMetadata } from '../../lib/metadata'
import {
  validateBody,
  UpdateAnalyticsSchema,
  UpdateChatWidgetSchema,
} from '../../lib/validation'

type SettingsContext = { Variables: { user: UserContext } }

const integrations = new Hono<SettingsContext>()

// ============ ANALYTICS CONFIGURATION ============

// Get analytics configuration
integrations.get('/analytics', requireAdmin, async (c) => {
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

    return c.json({
      analytics: {
        googleAnalyticsId: metadata.analytics?.googleAnalyticsId || null,
        yandexMetrikaId: metadata.analytics?.yandexMetrikaId || null,
      }
    })
  } catch (error) {
    console.error('Error fetching analytics config:', error)
    return c.json({ error: 'Failed to fetch analytics configuration' }, 500)
  }
})

// Update analytics configuration
integrations.patch('/analytics', requireAdmin, async (c) => {
  try {
    const user = c.get('user')

    const validation = await validateBody(c, UpdateAnalyticsSchema)
    if (!validation.success) {
      return validation.response
    }

    const { googleAnalyticsId, yandexMetrikaId } = validation.data

    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)
    const currentAnalytics = metadata.analytics || {}

    const updatedAnalytics = {
      ...currentAnalytics,
      ...(googleAnalyticsId !== undefined && {
        googleAnalyticsId: googleAnalyticsId || undefined
      }),
      ...(yandexMetrikaId !== undefined && {
        yandexMetrikaId: yandexMetrikaId || undefined
      }),
    }

    // If both are empty, remove the analytics object entirely
    const hasValues = updatedAnalytics.googleAnalyticsId || updatedAnalytics.yandexMetrikaId
    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          analytics: hasValues ? updatedAnalytics : undefined
        })
      }
    })

    return c.json({
      message: 'Analytics configuration updated successfully',
      analytics: {
        googleAnalyticsId: updatedAnalytics.googleAnalyticsId || null,
        yandexMetrikaId: updatedAnalytics.yandexMetrikaId || null,
      }
    })
  } catch (error) {
    console.error('Error updating analytics config:', error)
    return c.json({ error: 'Failed to update analytics configuration' }, 500)
  }
})

// Delete analytics configuration
integrations.delete('/analytics', requireAdmin, async (c) => {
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
          analytics: undefined
        })
      }
    })

    return c.json({ message: 'Analytics configuration deleted successfully' })
  } catch (error) {
    console.error('Error deleting analytics config:', error)
    return c.json({ error: 'Failed to delete analytics configuration' }, 500)
  }
})

// ============ CHAT WIDGET CONFIGURATION ============

// Get chat widget configuration
integrations.get('/chat-widget', requireAdmin, async (c) => {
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

    return c.json({
      chatWidget: {
        code: metadata.chatWidget?.code || null,
      }
    })
  } catch (error) {
    console.error('Error fetching chat widget config:', error)
    return c.json({ error: 'Failed to fetch chat widget configuration' }, 500)
  }
})

// Update chat widget configuration
integrations.patch('/chat-widget', requireAdmin, async (c) => {
  try {
    const user = c.get('user')

    const validation = await validateBody(c, UpdateChatWidgetSchema)
    if (!validation.success) {
      return validation.response
    }

    const { code } = validation.data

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
          chatWidget: code ? { code } : undefined
        })
      }
    })

    return c.json({
      message: 'Chat widget configuration updated successfully',
      chatWidget: {
        code: code || null,
      }
    })
  } catch (error) {
    console.error('Error updating chat widget config:', error)
    return c.json({ error: 'Failed to update chat widget configuration' }, 500)
  }
})

// Delete chat widget configuration
integrations.delete('/chat-widget', requireAdmin, async (c) => {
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
          chatWidget: undefined
        })
      }
    })

    return c.json({ message: 'Chat widget configuration deleted successfully' })
  } catch (error) {
    console.error('Error deleting chat widget config:', error)
    return c.json({ error: 'Failed to delete chat widget configuration' }, 500)
  }
})

export default integrations
