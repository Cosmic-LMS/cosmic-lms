import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import { reportError } from './lib/error-reporting'
import { createCsrfProtection } from './middleware/csrf'
import { apiSecureHeaders } from './middleware/security-headers'
import path from 'path'
import authRoutes from './routes/auth'
import curriculumRoutes from './routes/curriculum/index'
import editorRoutes from './routes/editor'
import sharedBlocksRoutes from './routes/shared-blocks'
import databasesRoutes from './routes/databases'
import settingsRoutes from './routes/settings'
import uploadRoutes from './routes/upload'
import videoRoutes from './routes/video'
import certificatesRoutes from './routes/certificates'
import setupRoutes from './routes/setup'
import healthRoutes from './routes/health'
import webhookRoutes from './routes/webhook'
import supportRoutes from './routes/support'
import { authMiddleware } from './middleware/auth'
import { env } from './config/env'
import { getEditionInfo, isCloudEditionActive } from './lib/edition'
import { paths } from './lib/paths'
import { prisma } from './lib/prisma'
import { DB_MAX_CONNECT_WAIT_MS } from './lib/db-wake'
import { runShutdownHooks } from './lib/shutdown'
import { startSupportMediaRetention } from './lib/support-media-retention'
import { parseTenantMetadata } from './lib/metadata'
import { createOpenAPIDoc } from './lib/openapi'

const app = new Hono()

// Any exception a handler or middleware lets escape ends up here. Report it
// before answering, otherwise it is only a log line and a bare 500.
// HTTPException is a deliberate response (401, 413, ...), not a failure.
// Sub-apps mounted with app.route() inherit this handler unless they set their own.
app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return err.getResponse()
  }
  reportError(err, { method: c.req.method, path: c.req.path })
  console.error(`Unhandled error on ${c.req.method} ${c.req.path}:`, err)
  return c.json({ error: 'Internal server error' }, 500)
})

// Pre-compute wildcard patterns from ALLOWED_ORIGINS (e.g. "*.example.com")
const _wildcardSuffixes = env.ALLOWED_ORIGINS
  .filter(o => o.startsWith('*.'))
  .map(o => o.slice(1)) // "*.example.com" → ".example.com"
const _exactOrigins = new Set(env.ALLOWED_ORIGINS.filter(o => !o.startsWith('*.')))

app.use('/*', cors({
  origin: (origin) => {
    if (!origin) return origin
    if (_exactOrigins.has(origin)) return origin
    // Check wildcard patterns: https://app.example.com matches *.example.com
    try {
      const host = new URL(origin).hostname
      if (_wildcardSuffixes.some(suffix => host.endsWith(suffix) && host !== suffix.slice(1))) {
        return origin
      }
    } catch {}
    return null
  },
  credentials: true,
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
}))

// Cookie-authenticated state-changing requests must come from an allowed
// origin and carry JSON/multipart (see middleware/csrf.ts).
app.use('/*', createCsrfProtection(env.ALLOWED_ORIGINS))

app.use('/*', apiSecureHeaders)

// Prevent CDN/proxy from caching authenticated API responses
app.use('/*', async (c, next) => {
  await next()
  // Only skip cache headers for explicitly public endpoints
  const path = c.req.path
  if (path === '/' || path.startsWith('/public/') || path === '/edition' || path === '/setup/status') return
  c.header('Cache-Control', 'private, no-store, no-cache, must-revalidate')
  c.header('Pragma', 'no-cache')
})

app.get('/', (c) => c.json({ message: 'CosmicLMS API is running' }))

// Edition info endpoint
app.get('/edition', (c) => {
  return c.json(getEditionInfo())
})

// Health probes. Registered here rather than inside registerRoutes() so they
// exist no matter what happens during route or plugin loading.
app.route('/health', healthRoutes)

// Public branding endpoint (no auth required)
app.get('/public/branding', async (c) => {
  const DEFAULT_BRANDING = {
    slug: 'cosmic',
    schoolName: 'CosmicLMS',
    schoolTagline: 'Education OS',
    schoolIcon: null,
    schoolLogo: null,
    publicRegistrationEnabled: true
  }

  try {
    // Cloud Edition: return default branding for unauthenticated users
    // (authenticated users get tenant-specific branding via /settings/branding)
    if (isCloudEditionActive()) {
      return c.json({ branding: DEFAULT_BRANDING, chatWidget: { code: null }, supportLinks: null })
    }

    // Community Edition: single-tenant, get the first tenant's branding
    const tenant = await prisma.tenant.findFirst({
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
      // Return default branding if no tenant exists yet
      return c.json({ branding: DEFAULT_BRANDING, chatWidget: { code: null }, supportLinks: null })
    }

    // Parse metadata for publicRegistrationEnabled and analytics settings
    const metadata = parseTenantMetadata(tenant.metadata)
    const publicRegistrationEnabled = metadata?.publicRegistrationEnabled !== false // default true
    const googleOauthEnabled = !!metadata?.oauth?.google?.enabled && !!metadata?.oauth?.google?.clientId

    return c.json({
      branding: {
        slug: tenant.slug,
        schoolName: tenant.schoolName,
        schoolTagline: tenant.schoolTagline,
        schoolIcon: tenant.schoolIcon,
        schoolLogo: tenant.schoolLogo,
        schoolLogoLight: metadata?.schoolLogoLight ?? null,
        publicRegistrationEnabled,
        googleOauthEnabled,
      },
      analytics: {
        googleAnalyticsId: metadata?.analytics?.googleAnalyticsId || null,
        yandexMetrikaId: metadata?.analytics?.yandexMetrikaId || null,
      },
      chatWidget: {
        code: metadata?.chatWidget?.code || null,
      },
      supportLinks: metadata?.supportLinks || null,
    })
  } catch (error) {
    console.error('Error fetching public branding:', error)
    return c.json({
      branding: {
        slug: 'cosmic',
        schoolName: 'CosmicLMS',
        schoolTagline: 'Education OS',
        schoolIcon: null,
        schoolLogo: null,
        publicRegistrationEnabled: true
      },
      chatWidget: { code: null },
      supportLinks: null,
    })
  }
})

// Public lesson metadata for social media OG previews (no auth required)
app.get('/public/meta/lesson/:courseSlug/:lessonSlug', async (c) => {
  try {
    // Cloud edition: skip (tenant can't be resolved without auth)
    if (isCloudEditionActive()) {
      return c.json({ lesson: null })
    }

    const courseSlug = c.req.param('courseSlug')
    const lessonSlug = c.req.param('lessonSlug')

    const lesson = await prisma.lesson.findFirst({
      where: {
        slug: lessonSlug,
        section: {
          course: {
            slug: courseSlug,
          },
        },
      },
      select: {
        title: true,
        section: {
          select: {
            title: true,
            course: {
              select: {
                title: true,
              },
            },
          },
        },
      },
    })

    if (!lesson) {
      return c.json({ lesson: null })
    }

    return c.json({
      lesson: {
        title: lesson.title,
        sectionTitle: lesson.section.title,
        courseTitle: lesson.section.course.title,
      },
    })
  } catch (error) {
    console.error('Error fetching public lesson meta:', error)
    return c.json({ lesson: null })
  }
})

// ============ CLOUD EDITION EXTENSION POINT ============
// Conditionally load cloud routes if cloud module is available
// IMPORTANT: Cloud routes are registered BEFORE core routes
// This allows cloud auth handlers to take precedence (route override pattern)
async function registerCloudRoutes(): Promise<void> {
  if (isCloudEditionActive()) {
    try {
      // Dynamic import from absolute path - more reliable than relative paths
      const cloudModulePath = path.join(paths.CLOUD_API, 'index.ts')
      const cloudModule = await import(cloudModulePath)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(cloudModule as any).registerCloudRoutes(app)
      console.log('☁️  Cloud routes registered successfully')
    } catch (error) {
      console.error('⚠️  Cloud module not available. Running in community mode.')
      console.error('   Error details:', error)
      console.warn('   To enable cloud features:')
      console.warn('   1. Initialize git submodule: git submodule update --init --recursive')
      console.warn('   2. Set CLOUD_EDITION=true in environment')
    }
  }
}

// ============ PLUGIN SYSTEM ============
// Load plugins from packages/*/src/manifest.ts via plugin loader
async function registerPlugins(): Promise<void> {
  try {
    const { loadPlugins } = await import('./lib/plugin-loader.js')
    const { getActiveVideoService } = await import('./lib/video/video-service.js')
    await loadPlugins(app, {
      authMiddleware,
      prisma,
      downloadVideo: async (tenantId: string, videoId: string) => {
        const videoService = await getActiveVideoService(tenantId)
        return videoService.downloadVideoMp4(videoId, '360p')
      },
    })
  } catch (err) {
    console.warn('⚠️ Plugin loader error:', (err as Error)?.message || err)
  }
}

// Register routes in correct order
async function registerRoutes(): Promise<void> {
  // Setup routes FIRST - these work even without database tables
  app.route('/setup', setupRoutes)

  // Register cloud routes (if active)
  // Cloud auth routes override main auth routes using first-match routing
  await registerCloudRoutes()

  // Core routes (community edition, or fallback when cloud is active)
  app.route('/auth', authRoutes)
  app.route('/curriculum', curriculumRoutes)
  app.route('/editor/shared-blocks', sharedBlocksRoutes)
  app.route('/editor', editorRoutes)
  app.route('/databases', databasesRoutes)
  app.route('/settings', settingsRoutes)
  app.route('/upload', uploadRoutes)
  app.route('/video', videoRoutes)
  app.route('/certificates', certificatesRoutes)
  app.route('/webhook', webhookRoutes)
  app.route('/support', supportRoutes)

  // Load plugins (AI module, etc.)
  await registerPlugins()

  // OpenAPI documentation (Swagger UI at /docs)
  const openapi = createOpenAPIDoc()
  app.route('/', openapi)
}

// ============ GRACEFUL SHUTDOWN ============
// Platforms stop a container by sending SIGTERM and waiting a grace period
// before SIGKILL. Without a handler the process ignores the signal and is
// killed outright (exit 137), which cuts in-flight requests mid-response and
// abandons background work halfway through.
//
// The budget must stay under the platform's grace period, or the drain gets
// killed while it is still draining. Docker's default is 10s; deployments that
// want to wait longer raise both this and the platform setting together.
// Parsed rather than `Number(...) || 8000`: 0 is falsy, so that idiom silently
// turns an explicit "do not wait" into an 8 second wait.
const SHUTDOWN_TIMEOUT_MS = (() => {
  const raw = process.env.SHUTDOWN_TIMEOUT_MS
  if (raw === undefined || raw === '') return 8000
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || parsed < 0) {
    console.warn(`Ignoring invalid SHUTDOWN_TIMEOUT_MS="${raw}", using 8000ms`)
    return 8000
  }
  return parsed
})()

function installSignalHandlers(server: { stop: (closeActiveConnections?: boolean) => unknown }): void {
  let shuttingDown = false

  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      // A second signal is an operator saying "stop waiting". Honour it.
      console.warn(`[Shutdown] ${signal} received again — exiting now`)
      process.exit(1)
    }
    shuttingDown = true

    console.log(`[Shutdown] ${signal} received, draining (budget ${SHUTDOWN_TIMEOUT_MS}ms)`)
    const startedAt = Date.now()

    // Stop accepting new connections first, then let registered subsystems wind
    // down. Doing it in this order means nothing new arrives while they close.
    try {
      await server.stop()
      console.log('[Shutdown] HTTP server: stopped accepting connections')
    } catch (error) {
      console.error('[Shutdown] HTTP server:', error instanceof Error ? error.message : String(error))
    }

    const remaining = SHUTDOWN_TIMEOUT_MS - (Date.now() - startedAt)
    const clean = await runShutdownHooks(Math.max(remaining, 0))

    try {
      await prisma.$disconnect()
    } catch {
      // Exiting anyway; a failed disconnect changes nothing.
    }

    console.log(`[Shutdown] Complete in ${Date.now() - startedAt}ms`)
    // Non-zero on an unclean drain so the platform's deploy log shows it.
    process.exit(clean ? 0 : 1)
  }

  process.on('SIGTERM', () => void shutdown('SIGTERM'))
  process.on('SIGINT', () => void shutdown('SIGINT'))
}

// Start server
;(async () => {
  // Register all routes before starting server
  await registerRoutes()

  const server = Bun.serve({
    port: env.PORT,
    fetch: app.fetch,
    // Seconds. Bun counts a request whose handler is still working as idle, so
    // this has to outlast the wait for a sleeping database (see lib/db-wake.ts).
    idleTimeout: DB_MAX_CONNECT_WAIT_MS / 1000 + 10,
  })

  installSignalHandlers(server)
  startSupportMediaRetention()

  const editionInfo = getEditionInfo()
  console.log(`🚀 CosmicLMS API server running on port ${env.PORT}`)
  console.log(`📦 Edition: ${editionInfo.edition.toUpperCase()} v${editionInfo.version}`)
  console.log(`📡 Allowed origins: ${env.ALLOWED_ORIGINS.join(', ')}`)
})()
