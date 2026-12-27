import { Hono } from 'hono'
import { prisma } from '../../lib/prisma'
import { requireAdmin } from '../../middleware/auth'
import { UserContext } from '../../types/hono'
import { parseTenantMetadata, updateTenantMetadata } from '../../lib/metadata'
import { encrypt } from '../../lib/encryption'
import { env } from '../../config/env'
import { isCloudEditionActive } from '../../lib/edition'

type SettingsContext = { Variables: { user: UserContext } }

const storage = new Hono<SettingsContext>()

// ============ S3 STORAGE CONFIGURATION ============

// Get storage configuration
storage.get('/storage', requireAdmin, async (c) => {
  try {
    if (isCloudEditionActive()) {
      return c.json({ error: 'Storage configuration is not available in Cloud Edition' }, 400)
    }

    const user = c.get('user')
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)

    if (!metadata.storage) {
      return c.json({ configured: false })
    }

    // Return config without secret key
    return c.json({
      configured: true,
      storage: {
        provider: metadata.storage.provider,
        endpoint: metadata.storage.endpoint,
        region: metadata.storage.region,
        bucket: metadata.storage.bucket,
        accessKeyId: metadata.storage.accessKeyId,
        publicUrl: metadata.storage.publicUrl,
        imageProcessing: metadata.storage.imageProcessing,
      }
    })
  } catch (error) {
    console.error('Error fetching storage config:', error)
    return c.json({ error: 'Failed to fetch storage configuration' }, 500)
  }
})

// Update storage configuration
storage.post('/storage', requireAdmin, async (c) => {
  try {
    if (isCloudEditionActive()) {
      return c.json({ error: 'Storage configuration is not available in Cloud Edition' }, 400)
    }

    if (!env.ENCRYPTION_KEY) {
      return c.json({ error: 'ENCRYPTION_KEY not configured on server' }, 500)
    }

    const user = c.get('user')
    const body = await c.req.json()
    const {
      provider,
      endpoint,
      region,
      bucket,
      accessKeyId,
      secretAccessKey,
      publicUrl,
      imageProcessing
    } = body

    // Load existing config to allow partial updates
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const existingMetadata = parseTenantMetadata(tenant.metadata)
    const existingStorage = existingMetadata.storage

    // Use existing values as fallback for fields not provided
    const finalProvider = provider || existingStorage?.provider
    const finalEndpoint = endpoint || existingStorage?.endpoint
    const finalBucket = bucket || existingStorage?.bucket
    const finalAccessKeyId = accessKeyId || existingStorage?.accessKeyId

    // Validate required fields
    if (!finalProvider || !finalEndpoint || !finalBucket || !finalAccessKeyId) {
      return c.json({
        error: 'Missing required fields: provider, endpoint, bucket, accessKeyId'
      }, 400)
    }

    // If no new secretAccessKey provided, reuse existing encrypted one
    if (!secretAccessKey && !existingStorage?.secretAccessKey) {
      return c.json({
        error: 'Missing required field: secretAccessKey'
      }, 400)
    }

    // Determine the secret key to use for testing and saving
    let decryptedSecretKey: string
    let encryptedSecretKey: string

    if (secretAccessKey) {
      // New secret key provided — encrypt it
      decryptedSecretKey = secretAccessKey
      encryptedSecretKey = encrypt(secretAccessKey, env.ENCRYPTION_KEY)
    } else {
      // Reuse existing encrypted key — decrypt for connection test
      const { decrypt } = await import('../../lib/encryption.js')
      encryptedSecretKey = existingStorage!.secretAccessKey
      decryptedSecretKey = decrypt(encryptedSecretKey, env.ENCRYPTION_KEY)
    }

    // Test connection before saving
    const { S3Provider } = await import('../../lib/storage/providers/s3-provider.js')
    const testProvider = new S3Provider({
      endpoint: finalEndpoint,
      region: region ?? existingStorage?.region ?? undefined,
      bucket: finalBucket,
      accessKeyId: finalAccessKeyId,
      secretAccessKey: decryptedSecretKey,
      publicUrl: publicUrl ?? existingStorage?.publicUrl,
    })

    const verifyResult = await testProvider.verify()
    if (!verifyResult.success) {
      return c.json({
        error: 'STORAGE_CONNECTION_FAILED',
        details: verifyResult.error,
      }, 400)
    }

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          storage: {
            provider: finalProvider,
            endpoint: finalEndpoint,
            region: region ?? existingStorage?.region ?? '',
            bucket: finalBucket,
            accessKeyId: finalAccessKeyId,
            secretAccessKey: encryptedSecretKey,
            publicUrl: publicUrl ?? existingStorage?.publicUrl,
            imageProcessing: imageProcessing ?? existingStorage?.imageProcessing,
          }
        })
      }
    })

    return c.json({
      message: 'Storage configuration saved successfully',
      storage: {
        provider: finalProvider,
        endpoint: finalEndpoint,
        region: region ?? existingStorage?.region ?? '',
        bucket: finalBucket,
        accessKeyId: finalAccessKeyId,
        publicUrl: publicUrl ?? existingStorage?.publicUrl,
        imageProcessing: imageProcessing ?? existingStorage?.imageProcessing,
      }
    })
  } catch (error) {
    console.error('Error updating storage config:', error)
    return c.json({ error: 'Failed to update storage configuration' }, 500)
  }
})

// Delete storage configuration
storage.delete('/storage', requireAdmin, async (c) => {
  try {
    if (isCloudEditionActive()) {
      return c.json({ error: 'Storage configuration is not available in Cloud Edition' }, 400)
    }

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
          storage: undefined
        })
      }
    })

    return c.json({ message: 'Storage configuration deleted successfully' })
  } catch (error) {
    console.error('Error deleting storage config:', error)
    return c.json({ error: 'Failed to delete storage configuration' }, 500)
  }
})

// Test storage connection
storage.post('/storage/test', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const { getStorageService } = await import('../../lib/storage/index.js')
    const storageService = getStorageService(user.tenantId)

    const provider = await storageService.initProvider()
    if (!provider) {
      return c.json({ error: 'STORAGE_NOT_CONFIGURED' }, 400)
    }

    const verifyResult = await provider.verify()
    if (!verifyResult.success) {
      console.error('Storage test failed:', verifyResult.error)
      return c.json({ error: 'STORAGE_TEST_FAILED', details: verifyResult.error }, 400)
    }

    return c.json({ message: 'ok' })
  } catch (error) {
    console.error('Error testing storage:', error)
    return c.json({ error: 'STORAGE_TEST_FAILED' }, 500)
  }
})

// ============ BUNNY STREAM CONFIGURATION ============

// Get Bunny Stream configuration
storage.get('/bunny', requireAdmin, async (c) => {
  try {
    // Cloud Edition uses env vars, no tenant config needed
    if (isCloudEditionActive()) {
      const configured = !!(env.cloud?.BUNNY_LIBRARY_ID && env.cloud?.BUNNY_API_KEY)
      return c.json({
        configured,
        isCloudEdition: true,
        bunny: configured
          ? {
              libraryId: env.cloud!.BUNNY_LIBRARY_ID,
              pullZone: env.cloud!.BUNNY_PULL_ZONE,
            }
          : null,
      })
    }

    const user = c.get('user')
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)

    return c.json({
      configured: !!metadata.bunny,
      isCloudEdition: false,
      bunny: metadata.bunny
        ? {
            libraryId: metadata.bunny.libraryId,
            pullZone: metadata.bunny.pullZone,
            // Lets the UI show whether encoding callbacks can be verified.
            // Keys themselves are never returned.
            webhookReady: !!metadata.bunny.readOnlyApiKey,
          }
        : null,
    })
  } catch (error) {
    console.error('Error fetching Bunny config:', error)
    return c.json({ error: 'Failed to fetch video hosting configuration' }, 500)
  }
})

// Update Bunny Stream configuration
storage.post('/bunny', requireAdmin, async (c) => {
  try {
    if (isCloudEditionActive()) {
      return c.json(
        { error: 'Video hosting configuration is not available in Cloud Edition' },
        400
      )
    }

    if (!env.ENCRYPTION_KEY) {
      return c.json({ error: 'ENCRYPTION_KEY not configured on server' }, 500)
    }

    const user = c.get('user')
    const body = await c.req.json()
    const { libraryId, apiKey, pullZone, readOnlyApiKey } = body

    // Validate required fields
    if (!libraryId || !apiKey || !pullZone) {
      return c.json(
        { error: 'Missing required fields: libraryId, apiKey, pullZone' },
        400
      )
    }

    // Test connection before saving
    const { BunnyStreamProvider } = await import('../../lib/video/providers/bunny-provider.js')
    const testProvider = new BunnyStreamProvider({
      libraryId,
      apiKey,
      pullZone,
    })

    const isValid = await testProvider.verify()
    if (!isValid) {
      return c.json(
        { error: 'Bunny Stream connection failed. Please check your credentials.' },
        400
      )
    }

    // Encrypt API key
    const encryptedApiKey = encrypt(apiKey, env.ENCRYPTION_KEY)

    // Update tenant metadata
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          bunny: {
            libraryId,
            apiKey: encryptedApiKey,
            pullZone,
            // Optional, and worth pasting: Bunny signs webhooks with the
            // read-only key, so without it encoding callbacks cannot be
            // verified and get rejected. Upload and playback work either way.
            ...(readOnlyApiKey
              ? { readOnlyApiKey: encrypt(readOnlyApiKey, env.ENCRYPTION_KEY) }
              : {}),
          },
        }),
      },
    })

    return c.json({
      message: 'Video hosting configuration saved successfully',
      bunny: {
        libraryId,
        pullZone,
      },
    })
  } catch (error) {
    console.error('Error updating Bunny config:', error)
    return c.json({ error: 'Failed to update video hosting configuration' }, 500)
  }
})

// Delete Bunny Stream configuration
storage.delete('/bunny', requireAdmin, async (c) => {
  try {
    if (isCloudEditionActive()) {
      return c.json(
        { error: 'Video hosting configuration is not available in Cloud Edition' },
        400
      )
    }

    const user = c.get('user')
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId },
      select: { metadata: true },
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    await prisma.tenant.update({
      where: { id: user.tenantId },
      data: {
        metadata: updateTenantMetadata(tenant.metadata, {
          bunny: undefined,
        }),
      },
    })

    return c.json({ message: 'Video hosting configuration deleted successfully' })
  } catch (error) {
    console.error('Error deleting Bunny config:', error)
    return c.json({ error: 'Failed to delete video hosting configuration' }, 500)
  }
})

// Test Bunny Stream connection
storage.post('/bunny/test', requireAdmin, async (c) => {
  try {
    const user = c.get('user')
    const { getVideoService } = await import('../../lib/video/index.js')
    const videoService = getVideoService(user.tenantId)

    const isValid = await videoService.verify()
    if (!isValid) {
      return c.json({ error: 'Video hosting not configured or connection failed' }, 400)
    }

    return c.json({ message: 'Video hosting connection test successful' })
  } catch (error) {
    console.error('Error testing Bunny connection:', error)
    return c.json({ error: 'Video hosting test failed' }, 500)
  }
})

export default storage
