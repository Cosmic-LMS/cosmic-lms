import { loadEnvFileForIntegration, checkDatabaseEnvironment, verifyDatabaseConnection, createTestApp, startTestServer, cleanupTestData } from '../setup'
import { prisma } from '../../../src/lib/prisma.js'
import authRoutes from '../../../src/routes/auth'
import settingsRoutes from '../../../src/routes/settings/index.js'
import uploadRoutes from '../../../src/routes/upload.js'
import { createAuthClient, type AuthResponse } from '../helpers/index.js'
import { createTestUserData } from '../helpers/test-factory.js'

// Load environment
loadEnvFileForIntegration()

// Shared state
let baseUrl: string
let server: any
let authClient: ReturnType<typeof createAuthClient>
let isInitialized = false

/**
 * Initialize test server for settings tests
 * Call this in beforeAll of each test file
 */
export async function initSettingsTestServer(port: number = 5010) {
  if (isInitialized) {
    return { baseUrl, server, authClient }
  }

  // Verify TEST_DATABASE_URL is set
  if (!checkDatabaseEnvironment()) {
    console.log('⏭️  Skipping integration tests - TEST_DATABASE_URL not configured')
    process.exit(0)
  }

  // Verify database connection
  await verifyDatabaseConnection(prisma)

  // Ensure test data is clean before starting
  await cleanupTestData(prisma)

  // Create test app with auth, settings and upload routes
  const app = createTestApp([
    { path: '/auth', handler: authRoutes },
    { path: '/settings', handler: settingsRoutes },
    { path: '/upload', handler: uploadRoutes }
  ])

  // Start test server
  const result = startTestServer(app, port)
  baseUrl = result.baseUrl
  server = result.server

  // Create auth client
  authClient = createAuthClient(baseUrl)

  isInitialized = true

  return { baseUrl, server, authClient }
}

/**
 * Stop test server
 * Call this in afterAll of each test file
 */
export function stopSettingsTestServer() {
  if (server) {
    server.stop()
    console.log('🛑 Test server stopped')
  }
  isInitialized = false
}

/**
 * Clean up test data
 * Call this in afterEach
 */
export async function cleanupSettingsTestData() {
  await cleanupTestData(prisma)
}

/**
 * Register a test user
 */
export async function registerTestUser(label: string, overrides: Parameters<typeof createTestUserData>[0] & { roles?: string[] } = {}) {
  const { roles, ...userDataOverrides } = overrides
  const userData = createTestUserData({ label, ...userDataOverrides })
  const res = await authClient.registerUser(userData)
  // The API ignores roles at registration (security); set them directly.
  if (roles && res.ok) {
    const body = await res.json() as AuthResponse
    await prisma.staff.update({ where: { id: body.user!.id }, data: { roles: roles as any } })
  }
  return { ...userData, roles }
}

/**
 * Login and get auth token
 */
export async function loginAndGetToken(email: string, password: string): Promise<string> {
  const response = await authClient.loginUser({ email, password, type: 'staff' })
  if (response.status !== 200) {
    throw new Error(`Login failed with status ${response.status}`)
  }
  const data = await response.json() as AuthResponse
  if (!data.token) {
    throw new Error('No token in login response')
  }
  return data.token
}

/**
 * Make authenticated request to settings API
 */
export async function makeSettingsRequest(
  path: string,
  options: {
    method?: string
    token: string
    body?: any
  }
) {
  return authClient.makeRequest(path, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${options.token}`
    },
    ...(options.body && { body: JSON.stringify(options.body) })
  })
}

/**
 * Get base URL for direct fetch calls
 */
export function getBaseUrl(): string {
  return baseUrl
}

// Re-export prisma for direct database access in tests
export { prisma }
