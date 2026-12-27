import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { requireAdmin } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import {
  validateBody,
  UpdateFeatureFlagSchema,
  BulkUpdateFeatureFlagsSchema,
} from '../../lib/validation'

type SettingsContext = { Variables: { user: UserContext } }

/**
 * Default feature flags organized by module
 *
 * Module Architecture:
 * - CORE: Always enabled (auth, courses, content, progress, enrollments)
 * - MODULES: Optional features controlled by these flags
 */
export const DEFAULT_FEATURE_FLAGS = [
  // ============ HOMEWORK MODULE ============
  {
    key: 'homework',
    enabled: true,
    description: 'Master switch for homework/projects system'
  },

  // ============ CONTENT BLOCKS (Extended) ============
  {
    key: 'content_block_code',
    enabled: true,
    description: 'Code blocks with syntax highlighting'
  },
  {
    key: 'content_block_test',
    enabled: true,
    description: 'Test/quiz blocks'
  },
  {
    key: 'content_block_task',
    enabled: true,
    description: 'Task blocks linked to course projects'
  },
  {
    key: 'content_block_modal',
    enabled: true,
    description: 'Modal blocks with nested content'
  },
  {
    key: 'content_block_sql_task',
    enabled: true,
    description: 'SQL task blocks with query validation'
  },
  {
    key: 'content_block_html',
    enabled: true,
    description: 'Custom HTML blocks for styled content'
  },

  // ============ TEST TYPES ============
  {
    key: 'test_type_multiple_choice',
    enabled: true,
    description: 'Multiple choice test questions'
  },
  {
    key: 'test_type_ordering',
    enabled: true,
    description: 'Ordering/sorting test questions'
  },
  {
    key: 'test_type_matching',
    enabled: true,
    description: 'Matching pairs test questions'
  },
  {
    key: 'test_type_fill_in_blanks',
    enabled: true,
    description: 'Fill in the blanks test questions'
  },

  // ============ CERTIFICATES MODULE ============
  {
    key: 'certificates',
    enabled: true,
    description: 'Enable certificate generation for course completion'
  },

  // ============ GAMIFICATION ============
  {
    key: 'gamification_drive',
    enabled: true,
    description: 'Drive momentum system — streak-based engagement mechanic'
  },
]

const featureFlags = new Hono<SettingsContext>()

// Get all feature flags for tenant
featureFlags.get('/', async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId

    // Get existing flags
    let flags = await prisma.featureFlag.findMany({
      where: { tenantId },
      orderBy: { key: 'asc' }
    })

    // Check if any default flags are missing and create them
    const existingKeys = new Set(flags.map(f => f.key))
    const missingFlags = DEFAULT_FEATURE_FLAGS.filter(f => !existingKeys.has(f.key))

    if (missingFlags.length > 0) {
      await Promise.all(
        missingFlags.map(flag =>
          prisma.featureFlag.upsert({
            where: {
              tenantId_key: { tenantId, key: flag.key }
            },
            create: {
              tenantId,
              ...flag
            },
            update: {} // Don't update if exists
          })
        )
      )

      // Re-fetch all flags
      flags = await prisma.featureFlag.findMany({
        where: { tenantId },
        orderBy: { key: 'asc' }
      })
    }

    return c.json({ flags })
  } catch (error) {
    console.error('Error fetching feature flags:', error)
    return c.json({ error: 'Failed to fetch feature flags' }, 500)
  }
})

// Get a specific feature flag
featureFlags.get('/:key', async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId
    const key = c.req.param('key')

    const flag = await prisma.featureFlag.findUnique({
      where: {
        tenantId_key: { tenantId, key }
      }
    })

    if (!flag) {
      // Check if it's a default flag and create it
      const defaultFlag = DEFAULT_FEATURE_FLAGS.find(f => f.key === key)
      if (defaultFlag) {
        const newFlag = await prisma.featureFlag.create({
          data: {
            tenantId,
            ...defaultFlag
          }
        })
        return c.json({ flag: newFlag })
      }
      return c.json({ error: 'Feature flag not found' }, 404)
    }

    return c.json({ flag })
  } catch (error) {
    console.error('Error fetching feature flag:', error)
    return c.json({ error: 'Failed to fetch feature flag' }, 500)
  }
})

// Update a feature flag (admin only)
featureFlags.patch('/:key', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId
    const key = c.req.param('key')

    // Validate request body with Zod
    const validation = await validateBody(c, UpdateFeatureFlagSchema)
    if (!validation.success) {
      return validation.response
    }

    const { enabled, description } = validation.data

    // Check if flag exists
    let flag = await prisma.featureFlag.findUnique({
      where: {
        tenantId_key: { tenantId, key }
      }
    })

    if (!flag) {
      // Check if it's a default flag and create it first
      const defaultFlag = DEFAULT_FEATURE_FLAGS.find(f => f.key === key)
      if (defaultFlag) {
        flag = await prisma.featureFlag.create({
          data: {
            tenantId,
            ...defaultFlag
          }
        })
      } else {
        return c.json({ error: 'Feature flag not found' }, 404)
      }
    }

    // Update the flag
    const updatedFlag = await prisma.featureFlag.update({
      where: {
        tenantId_key: { tenantId, key }
      },
      data: {
        ...(typeof enabled === 'boolean' && { enabled }),
        ...(description !== undefined && { description })
      }
    })

    return c.json({
      message: 'Feature flag updated successfully',
      flag: updatedFlag
    })
  } catch (error) {
    console.error('Error updating feature flag:', error)
    return c.json({ error: 'Failed to update feature flag' }, 500)
  }
})

// Bulk update feature flags (admin only)
featureFlags.patch('/', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const tenantId = user.tenantId

    // Validate request body with Zod
    const validation = await validateBody(c, BulkUpdateFeatureFlagsSchema)
    if (!validation.success) {
      return validation.response
    }

    const { flags } = validation.data

    const results = await Promise.all(
      flags.map(async ({ key, enabled, description }: { key: string; enabled?: boolean; description?: string }) => {
        return prisma.featureFlag.upsert({
          where: {
            tenantId_key: { tenantId, key }
          },
          create: {
            tenantId,
            key,
            enabled: enabled ?? true,
            description
          },
          update: {
            ...(typeof enabled === 'boolean' && { enabled }),
            ...(description !== undefined && { description })
          }
        })
      })
    )

    return c.json({
      message: 'Feature flags updated successfully',
      flags: results
    })
  } catch (error) {
    console.error('Error updating feature flags:', error)
    return c.json({ error: 'Failed to update feature flags' }, 500)
  }
})

export default featureFlags
