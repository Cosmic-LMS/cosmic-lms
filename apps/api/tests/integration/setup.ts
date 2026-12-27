import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { loadEnvFile } from '../config/env-loader.js'

// Re-export for convenience (integration tests should overwrite existing env vars)
export function loadEnvFileForIntegration() {
  loadEnvFile(true)
}

// Check if TEST_DATABASE_URL is configured
export function checkDatabaseEnvironment(): boolean {
  if (!process.env.TEST_DATABASE_URL) {
    console.error('❌ TEST_DATABASE_URL is required for integration tests')
    console.error('   Please set TEST_DATABASE_URL environment variable before running integration tests')
    console.error('   Example: export TEST_DATABASE_URL="postgresql://user:password@host:port/database"')
    return false
  }
  return true
}

// Verify database connection is available (required for integration tests)
export async function verifyDatabaseConnection(prisma: any) {
  try {
    await prisma.$connect()
    await prisma.$queryRaw`SELECT 1`
    console.log('✅ Database connection verified (using TEST_DATABASE_URL)')
  } catch (error) {
    console.error('❌ Database connection failed!')
    console.error('   Integration tests require TEST_DATABASE_URL to be set and accessible.')
    console.error('   Please verify TEST_DATABASE_URL points to a valid PostgreSQL database.')
    console.error(`   Error: ${error instanceof Error ? error.message : 'Unknown error'}`)
    throw new Error('Database connection required for integration tests')
  }
}

// Create test app instance with common middleware
export function createTestApp(routes: Array<{ path: string, handler: any }> = []) {
  const app = new Hono()

  app.use('/*', cors({
    origin: '*', // Allow all origins in tests
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  }))

  app.get('/', (c) => c.json({ message: 'CosmicLMS API is running' }))

  routes.forEach(route => {
    app.route(route.path, route.handler)
  })

  return app
}

// Start test server and return baseUrl and server instance
export function startTestServer(app: Hono, port: number = 5002) {
  const baseUrl = `http://localhost:${port}`

  const server = Bun.serve({
    port,
    fetch: app.fetch
  })

  console.log(`🧪 Test server started on ${baseUrl}`)
  return { baseUrl, server }
}

// Clean up test data
export async function cleanupTestData(prisma: any) {
  try {
    await prisma.staff.deleteMany({
      where: {
        email: {
          startsWith: 'test@'
        }
      }
    })
    await prisma.student.deleteMany({
      where: {
        email: {
          startsWith: 'test@'
        }
      }
    })
  } catch (error) {
    // Log but don't fail test on cleanup errors
    console.warn('Cleanup warning:', error instanceof Error ? error.message : 'Unknown error')
  }
}
