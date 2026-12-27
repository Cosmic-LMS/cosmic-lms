import { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import bcrypt from 'bcryptjs'
import { prisma } from '../lib/prisma'
import { parseTenantMetadata } from '../lib/metadata'

export interface ApiKeyContext {
  apiKeyAuth: boolean
  tenantId: string
}

// API key format: sk_ + 32 alphanumeric characters
const API_KEY_REGEX = /^sk_[a-zA-Z0-9_-]{32}$/
const LOOKUP_PREFIX_LENGTH = 12 // Characters after sk_ used for fast lookup

/**
 * Validate API key format
 */
export function isValidApiKeyFormat(key: string): boolean {
  return API_KEY_REGEX.test(key)
}

/**
 * Extract lookup prefix from API key (first 12 chars after sk_)
 */
export function extractLookupPrefix(key: string): string {
  return key.slice(3, 3 + LOOKUP_PREFIX_LENGTH)
}

/**
 * Middleware that checks for API key authentication (Bearer sk_...)
 * If valid API key is found, sets apiKeyAuth=true and tenantId in context
 * If not an API key request, passes through to next middleware (e.g., JWT auth)
 */
export const apiKeyAuthMiddleware = createMiddleware<{
  Variables: Partial<ApiKeyContext>
}>(async (c, next) => {
  const authHeader = c.req.header('Authorization')

  // Check if this is an API key request (Bearer sk_...)
  if (authHeader?.startsWith('Bearer sk_')) {
    const key = authHeader.slice(7) // Remove "Bearer " prefix

    // Validate key format
    if (!isValidApiKeyFormat(key)) {
      return c.json({ error: 'Unauthorized', code: 'INVALID_API_KEY_FORMAT' }, 401)
    }

    const tenant = await findTenantByApiKey(key)

    if (tenant) {
      c.set('apiKeyAuth', true)
      c.set('tenantId', tenant.id)

      return next()
    }

    // Invalid API key
    return c.json({ error: 'Unauthorized', code: 'INVALID_API_KEY' }, 401)
  }

  // Not an API key request, pass through
  return next()
})

/**
 * Find tenant by verifying API key against stored hash
 * Uses indexed lookupPrefix for O(1) lookup instead of O(n) scan
 */
async function findTenantByApiKey(key: string): Promise<{ id: string } | null> {
  const lookupPrefix = extractLookupPrefix(key)

  // Fast lookup by prefix using JSON path query
  const tenant = await prisma.tenant.findFirst({
    where: {
      isActive: true,
      metadata: {
        path: ['apiKey', 'lookupPrefix'],
        equals: lookupPrefix,
      },
    },
    select: {
      id: true,
      metadata: true,
    },
  })

  if (!tenant) {
    return null
  }

  const metadata = parseTenantMetadata(tenant.metadata)

  if (!metadata.apiKey?.hash) {
    return null
  }

  // Verify full key against stored hash
  const isMatch = await bcrypt.compare(key, metadata.apiKey.hash)

  if (isMatch) {
    return { id: tenant.id }
  }

  return null
}

/**
 * Helper to check if request is authenticated via API key
 */
export function isApiKeyAuth(c: Context): boolean {
  return c.get('apiKeyAuth') === true
}

/**
 * Helper to get tenant ID from API key auth context
 */
export function getApiKeyTenantId(c: Context): string | undefined {
  return c.get('tenantId')
}

/**
 * Get tenant ID from context (API key or JWT auth)
 * Returns tenant ID or null if not authenticated
 */
export function getTenantIdFromContext(c: Context): string | null {
  // Check API key auth first
  if (isApiKeyAuth(c)) {
    return getApiKeyTenantId(c) || null
  }

  // Fall back to JWT auth
  const user = c.get('user')
  return user?.tenantId || null
}
