process.env.NODE_ENV = 'test'

// Load .env file if it exists (don't overwrite existing env vars)
import { loadEnvFile } from './config/env-loader.js'
loadEnvFile()

// Set default test environment variables if not already set
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'test-jwt-secret-for-unit-testing-minimum-32-chars'
}
if (!process.env.PORT) {
  process.env.PORT = '5555'
}
if (!process.env.ALLOWED_ORIGINS) {
  process.env.ALLOWED_ORIGINS = 'http://localhost:3000'
}

import { beforeAll, afterAll } from 'bun:test'

beforeAll(() => {
  console.log('🧪 Setting up test environment...')
  if (process.env.DATABASE_URL || process.env.TEST_DATABASE_URL) {
    const dbUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || ''
    console.log(`📊 Test Database: ${dbUrl.replace(/:[^:@]+@/, ':****@')}`)
  }
  console.log(`🔐 JWT Secret: ${process.env.JWT_SECRET?.substring(0, 10)}... (${process.env.JWT_SECRET?.length} chars)`)
  console.log(`🌐 Port: ${process.env.PORT}`)
  console.log(`✅ Allowed Origins: ${process.env.ALLOWED_ORIGINS}`)
})

afterAll(async () => {
  console.log('✅ Test environment cleanup complete')

  // Cleanup Prisma connection (skip if not available, e.g., in unit tests)
  try {
    const { prisma } = await import('../src/lib/prisma.js')
    await prisma.$disconnect()
  } catch {
    // Prisma not available in this test context, skip cleanup
  }
})

