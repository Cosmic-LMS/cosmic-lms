import { Hono } from 'hono'
import { env } from '../config/env'
import { isCloudEditionActive } from '../lib/edition'
import { prisma } from '../lib/prisma'

const setup = new Hono()

export type SetupStatus = 'no_connection' | 'no_tables' | 'no_tenant' | 'no_staff' | 'ready'

export interface SetupStatusResponse {
  status: SetupStatus
  message: string
}

interface SetupTenantRequest {
  name: string
  slug: string
  schoolName?: string
  schoolTagline?: string
}

const logger = {
  error: (message: string, error?: unknown) => {
    console.error(`[setup] ${message}`, error instanceof Error ? error.message : error)
  },
  info: (message: string) => {
    console.log(`[setup] ${message}`)
  }
}

/**
 * Check database setup status using Prisma $queryRawUnsafe (reuses connection pool)
 */
async function checkSetupStatus(): Promise<SetupStatusResponse> {
  try {
    // 1. Check connection
    await prisma.$queryRawUnsafe('SELECT 1')

    // 2. Check if migrations have been applied (tenants table exists)
    const tablesResult = await prisma.$queryRawUnsafe<Array<{ exists: boolean }>>(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name = 'tenants'
      )
    `)

    if (!tablesResult[0]?.exists) {
      return { status: 'no_tables', message: 'Database migrations have not been applied' }
    }

    // The remaining checks describe a single-tenant install: one school, seeded
    // once before anyone can log in. A multi-tenant deployment has no such
    // school — every signup creates its own tenant, so an empty tenants table
    // is the normal starting state, not a misconfiguration. Reporting otherwise
    // sends the first visitor into a setup wizard asking them to name "their"
    // school on behalf of everybody.
    if (isCloudEditionActive()) {
      return { status: 'ready', message: 'Schema is ready; tenants are created on signup' }
    }

    // 3. Check if tenant exists
    const tenantResult = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>('SELECT COUNT(*) FROM tenants')
    if (Number(tenantResult[0]?.count) === 0) {
      return { status: 'no_tenant', message: 'No tenant has been created' }
    }

    // 4. Check if staff exists
    const staffResult = await prisma.$queryRawUnsafe<Array<{ count: bigint }>>('SELECT COUNT(*) FROM staff')
    if (Number(staffResult[0]?.count) === 0) {
      return { status: 'no_staff', message: 'Ready for first user registration' }
    }

    return { status: 'ready', message: 'System is fully configured' }
  } catch (error) {
    logger.error('Setup status check error:', error)
    return { status: 'no_connection', message: 'Cannot connect to database' }
  }
}

/**
 * GET /setup/status
 * Returns current setup status of the system
 */
setup.get('/status', async (c) => {
  const result = await checkSetupStatus()
  return c.json(result)
})

/**
 * POST /setup/migrate
 * Runs Prisma migrations programmatically
 * Only works if tables don't exist yet (self-protecting)
 */
setup.post('/migrate', async (c) => {
  const currentStatus = await checkSetupStatus()

  if (currentStatus.status !== 'no_tables') {
    return c.json(
      { error: 'Migrations have already been applied', currentStatus: currentStatus.status },
      400
    )
  }

  try {
    // Use db push for initial setup - it doesn't check migration history
    // and works better on empty databases
    const proc = Bun.spawn(['bunx', 'prisma', 'db', 'push'], {
      cwd: process.cwd(),
      env: { ...process.env },
      stdout: 'pipe',
      stderr: 'pipe'
    })

    const exitCode = await proc.exited

    if (exitCode !== 0) {
      const stderr = await new Response(proc.stderr).text()
      logger.error('Migration failed:', stderr)
      return c.json({ error: 'Migration failed', details: stderr }, 500)
    }

    const stdout = await new Response(proc.stdout).text()
    logger.info(`Migration completed: ${stdout}`)

    return c.json({ success: true, message: 'Migrations applied successfully' })
  } catch (error) {
    logger.error('Migration error:', error)
    return c.json({ error: 'Failed to run migrations' }, 500)
  }
})

/**
 * POST /setup/seed
 * Creates tenant for Community Edition with customizable settings
 * Only works if tables exist but no tenant yet (self-protecting)
 */
setup.post('/seed', async (c) => {
  const currentStatus = await checkSetupStatus()

  if (currentStatus.status === 'no_tables') {
    return c.json(
      { error: 'Run migrations first', currentStatus: currentStatus.status },
      400
    )
  }

  if (currentStatus.status !== 'no_tenant') {
    return c.json(
      { error: 'Tenant already exists', currentStatus: currentStatus.status },
      400
    )
  }

  try {
    // Parse optional tenant configuration from request body
    let tenantConfig: SetupTenantRequest = {
      name: 'My School',
      slug: 'cosmic',
      schoolName: 'CosmicLMS',
      schoolTagline: 'Education Platform'
    }

    try {
      const body = await c.req.json<Partial<SetupTenantRequest>>()
      if (body.name) tenantConfig.name = body.name.trim()
      if (body.slug) tenantConfig.slug = body.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-')
      if (body.schoolName) tenantConfig.schoolName = body.schoolName.trim()
      if (body.schoolTagline) tenantConfig.schoolTagline = body.schoolTagline.trim()
    } catch {
      // No body or invalid JSON - use defaults
    }

    const tenant = await prisma.tenant.create({
      data: {
        name: tenantConfig.name,
        slug: tenantConfig.slug,
        schoolName: tenantConfig.schoolName,
        schoolTagline: tenantConfig.schoolTagline
      }
    })

    logger.info(`Tenant created: ${tenant.slug}`)

    return c.json({
      success: true,
      message: 'Tenant created successfully',
      tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name }
    })
  } catch (error) {
    logger.error('Seed error:', error)
    return c.json({ error: 'Failed to create tenant' }, 500)
  }
})

export default setup
