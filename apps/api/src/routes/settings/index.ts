import { Hono } from 'hono'
import { authMiddleware, requireAdmin } from '../../middleware/auth'
import { prisma } from '../../lib/prisma'
import { UserContext } from '../../types/hono'
import featureFlags from './featureFlags'
import profile from './profile'
import email from './email'
import storage from './storage'
import team from './team'
import apiKey from './apiKey'
import integrations from './integrations'
import onboarding from './onboarding'
import telegramSettings from './telegram'
import vkSettings from './vk'
import oauthSettings from './oauth'

type SettingsContext = { Variables: { user: UserContext } }

const settings = new Hono<SettingsContext>()

// All settings routes require authentication
settings.use('*', authMiddleware)

// Mount sub-routers
settings.route('/feature-flags', featureFlags)
settings.route('/', profile)       // /profile, /branding, /registration
settings.route('/', email)         // /smtp, /email/test
settings.route('/', storage)       // /storage/*, /bunny/*
settings.route('/team', team)      // /team/*
settings.route('/api-key', apiKey) // /api-key/*
settings.route('/', integrations)  // /analytics/*, /chat-widget/*
settings.route('/onboarding', onboarding) // /onboarding/*
settings.route('/telegram', telegramSettings) // /telegram/*
settings.route('/vk', vkSettings)   // /vk — support chat VK channel
settings.route('/', oauthSettings)  // /oauth/google

// Content blocks usage (small, kept here)
settings.get('/content-blocks/usage', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId

    // Get all content blocks for this tenant's courses
    const blocks = await prisma.contentBlock.findMany({
      where: {
        lesson: {
          section: {
            course: {
              tenantId
            }
          }
        }
      },
      select: {
        type: true,
        content: true
      }
    })

    // Count blocks by type
    const blockCounts: Record<string, number> = {}
    const testTypeCounts: Record<string, number> = {}

    for (const block of blocks) {
      // Count block types
      const blockType = block.type
      blockCounts[blockType] = (blockCounts[blockType] || 0) + 1

      // Count test types (for test blocks)
      if (blockType === 'test' && block.content) {
        const content = block.content as { questionType?: string }
        const questionType = content.questionType || 'multiple-choice'
        testTypeCounts[questionType] = (testTypeCounts[questionType] || 0) + 1
      }
    }

    return c.json({
      blocks: blockCounts,
      testTypes: testTypeCounts
    })
  } catch (error) {
    console.error('Error fetching content blocks usage:', error)
    return c.json({ error: 'Failed to fetch content blocks usage' }, 500)
  }
})

export default settings
