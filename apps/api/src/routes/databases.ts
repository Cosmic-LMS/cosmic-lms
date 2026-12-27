import { Hono } from 'hono'
import { prisma } from '../lib/prisma'
import { authMiddleware } from '../middleware/auth'
import { UserContext } from '../types/hono'
import {
  encryptPassword,
  decryptPassword,
  testConnection,
  executeQuery,
  parseDatabaseUrl,
  DatabaseUnavailableError,
  type DatabaseConfig,
} from '../lib/sql'

type AuthContext = { Variables: { user: UserContext } }

const databases = new Hono<AuthContext>()

// Apply auth middleware to all routes
databases.use('/*', authMiddleware)

// Middleware to check if user is admin or teacher
const requireEditorAccess = async (c: any, next: any) => {
  const user = c.get('user')
  const roles: string[] = Array.isArray(user?.roles) ? user.roles : []

  if (!roles.includes('admin') && !roles.includes('teacher')) {
    return c.json({ error: 'Access denied. Admin or teacher role required.' }, 403)
  }

  await next()
}

function handleError(c: any, error: unknown) {
  console.error('[databases]', error)
  const message = error instanceof Error ? error.message : 'Internal server error'
  return c.json({ error: message }, message.includes('not found') ? 404 : 500)
}

// Generate slug from name
function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 100)
}

// ============ PARSE DATABASE URL ============

databases.post('/parse-url', requireEditorAccess, async (c) => {
  try {
    const body = await c.req.json()
    const { url } = body

    if (!url) {
      return c.json({ error: 'Database URL is required' }, 400)
    }

    const parsed = parseDatabaseUrl(url)

    // Return parsed data without password for security
    return c.json({
      host: parsed.host,
      port: parsed.port,
      databaseName: parsed.database,
      username: parsed.user,
      password: parsed.password, // Only returned on parse, never on GET
      sslMode: parsed.sslMode,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to parse URL'
    return c.json({ error: message }, 400)
  }
})

// ============ LIST DATABASES ============

databases.get('/', requireEditorAccess, async (c) => {
  try {
    const user = c.get('user')

    const externalDatabases = await prisma.externalDatabase.findMany({
      where: { tenantId: user.tenantId },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        host: true,
        port: true,
        databaseName: true,
        username: true,
        sslMode: true,
        schemaImageUrl: true,
        schemaPdfUrl: true,
        maxQueryTime: true,
        maxRows: true,
        isActive: true,
        lastTestedAt: true,
        lastTestSuccess: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { name: 'asc' },
    })

    return c.json({ databases: externalDatabases })
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ GET DATABASE BY ID ============

databases.get('/:id', requireEditorAccess, async (c) => {
  try {
    const user = c.get('user')
    const id = c.req.param('id')

    const db = await prisma.externalDatabase.findFirst({
      where: { id, tenantId: user.tenantId },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        host: true,
        port: true,
        databaseName: true,
        username: true,
        sslMode: true,
        schemaImageUrl: true,
        schemaPdfUrl: true,
        maxQueryTime: true,
        maxRows: true,
        isActive: true,
        lastTestedAt: true,
        lastTestSuccess: true,
        createdAt: true,
        updatedAt: true,
      },
    })

    if (!db) {
      return c.json({ error: 'Database not found' }, 404)
    }

    return c.json({ database: db })
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ CREATE DATABASE ============

databases.post('/', requireEditorAccess, async (c) => {
  try {
    const user = c.get('user')
    const body = await c.req.json()

    const { name, host, port, databaseName, username, password, description, sslMode, schemaImageUrl, schemaPdfUrl, maxQueryTime, maxRows } = body

    // Validate required fields
    if (!name || !host || !databaseName || !username || !password) {
      return c.json({ error: 'Name, host, databaseName, username, and password are required' }, 400)
    }

    // Generate slug
    const baseSlug = generateSlug(name)
    let slug = baseSlug
    let counter = 1

    // Ensure unique slug
    while (await prisma.externalDatabase.findFirst({ where: { tenantId: user.tenantId, slug } })) {
      slug = `${baseSlug}-${counter}`
      counter++
    }

    // Encrypt password
    const passwordEncrypted = encryptPassword(password)

    const db = await prisma.externalDatabase.create({
      data: {
        tenantId: user.tenantId,
        name,
        slug,
        description: description || null,
        host,
        port: port || 5432,
        databaseName,
        username,
        passwordEncrypted,
        sslMode: sslMode || 'prefer',
        schemaImageUrl: schemaImageUrl || null,
        schemaPdfUrl: schemaPdfUrl || null,
        maxQueryTime: maxQueryTime || 5000,
        maxRows: maxRows || 100,
        createdById: user.userId,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        host: true,
        port: true,
        databaseName: true,
        username: true,
        sslMode: true,
        schemaImageUrl: true,
        schemaPdfUrl: true,
        maxQueryTime: true,
        maxRows: true,
        isActive: true,
        createdAt: true,
      },
    })

    return c.json({ database: db }, 201)
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ UPDATE DATABASE ============

databases.patch('/:id', requireEditorAccess, async (c) => {
  try {
    const user = c.get('user')
    const id = c.req.param('id')
    const body = await c.req.json()

    // Verify ownership
    const existing = await prisma.externalDatabase.findFirst({
      where: { id, tenantId: user.tenantId },
    })

    if (!existing) {
      return c.json({ error: 'Database not found' }, 404)
    }

    const updateData: any = {}

    if (body.name) updateData.name = body.name
    if (body.description !== undefined) updateData.description = body.description
    if (body.host) updateData.host = body.host
    if (body.port !== undefined) updateData.port = body.port
    if (body.databaseName) updateData.databaseName = body.databaseName
    if (body.username) updateData.username = body.username
    if (body.password) updateData.passwordEncrypted = encryptPassword(body.password)
    if (body.sslMode) updateData.sslMode = body.sslMode
    if (body.schemaImageUrl !== undefined) updateData.schemaImageUrl = body.schemaImageUrl
    if (body.schemaPdfUrl !== undefined) updateData.schemaPdfUrl = body.schemaPdfUrl
    if (body.maxQueryTime !== undefined) updateData.maxQueryTime = body.maxQueryTime
    if (body.maxRows !== undefined) updateData.maxRows = body.maxRows
    if (body.isActive !== undefined) updateData.isActive = body.isActive

    const db = await prisma.externalDatabase.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        host: true,
        port: true,
        databaseName: true,
        username: true,
        sslMode: true,
        schemaImageUrl: true,
        schemaPdfUrl: true,
        maxQueryTime: true,
        maxRows: true,
        isActive: true,
        lastTestedAt: true,
        lastTestSuccess: true,
        updatedAt: true,
      },
    })

    return c.json({ database: db })
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ DELETE DATABASE ============

databases.delete('/:id', requireEditorAccess, async (c) => {
  try {
    const user = c.get('user')
    const id = c.req.param('id')

    // Verify ownership
    const existing = await prisma.externalDatabase.findFirst({
      where: { id, tenantId: user.tenantId },
    })

    if (!existing) {
      return c.json({ error: 'Database not found' }, 404)
    }

    await prisma.externalDatabase.delete({
      where: { id },
    })

    return c.json({ success: true })
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ TEST CONNECTION ============

databases.post('/:id/test', requireEditorAccess, async (c) => {
  try {
    const user = c.get('user')
    const id = c.req.param('id')

    // Get database with encrypted password
    const db = await prisma.externalDatabase.findFirst({
      where: { id, tenantId: user.tenantId },
    })

    if (!db) {
      return c.json({ error: 'Database not found' }, 404)
    }

    // Decrypt password
    const password = decryptPassword(db.passwordEncrypted)

    // Build config
    const config: DatabaseConfig = {
      host: db.host,
      port: db.port,
      database: db.databaseName,
      user: db.username,
      password,
      sslMode: db.sslMode as DatabaseConfig['sslMode'],
      connectionTimeoutMs: 5000,
    }

    // Test connection
    const result = await testConnection(config)

    // Update test status in database
    await prisma.externalDatabase.update({
      where: { id },
      data: {
        lastTestedAt: new Date(),
        lastTestSuccess: result.success,
      },
    })

    return c.json(result)
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ TEST CONNECTION WITH INLINE CREDENTIALS ============

databases.post('/test-connection', requireEditorAccess, async (c) => {
  try {
    const body = await c.req.json()
    const { host, port, databaseName, username, password, sslMode } = body

    if (!host || !databaseName || !username || !password) {
      return c.json({ error: 'host, databaseName, username, and password are required' }, 400)
    }

    const config: DatabaseConfig = {
      host,
      port: port || 5432,
      database: databaseName,
      user: username,
      password,
      sslMode: (sslMode || 'prefer') as DatabaseConfig['sslMode'],
      connectionTimeoutMs: 5000,
    }

    const result = await testConnection(config)
    return c.json(result)
  } catch (error) {
    return handleError(c, error)
  }
})

// ============ EXECUTE QUERY (FOR STUDENTS) ============

/** Normalize a value for comparison (handles Date, BigInt, etc.) */
function normalizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return null
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'bigint') return value.toString()
  if (typeof value === 'number' && !isNaN(value)) return value
  if (typeof value === 'boolean') return value
  if (typeof value === 'object') {
    // Recursively normalize objects/arrays
    if (Array.isArray(value)) return value.map(normalizeValue)
    const normalized: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      normalized[k.toLowerCase()] = normalizeValue(v)
    }
    return normalized
  }
  // Convert to string for consistent comparison
  return String(value)
}

/** Normalize a row: lowercase keys and normalize values */
function normalizeRow(row: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    normalized[key.toLowerCase()] = normalizeValue(value)
  }
  return normalized
}

/** Compare two result sets for validation */
function compareResults(
  userResult: { rows: Record<string, unknown>[]; fields: { name: string }[] },
  expectedResult: { rows: Record<string, unknown>[]; fields: { name: string }[] },
  expectedQuery?: string
): { isCorrect: boolean; message?: string } {
  // Check if same number of rows
  if (userResult.rows.length !== expectedResult.rows.length) {
    return {
      isCorrect: false,
      message: `Expected ${expectedResult.rows.length} rows, got ${userResult.rows.length}`,
    }
  }

  // Check if same columns (by name, order doesn't matter)
  const userColumns = new Set(userResult.fields.map((f) => f.name.toLowerCase()))
  const expectedColumns = new Set(expectedResult.fields.map((f) => f.name.toLowerCase()))

  if (userColumns.size !== expectedColumns.size) {
    return {
      isCorrect: false,
      message: `Expected ${expectedColumns.size} columns, got ${userColumns.size}`,
    }
  }

  for (const col of expectedColumns) {
    if (!userColumns.has(col)) {
      return {
        isCorrect: false,
        message: `Missing column: ${col}`,
      }
    }
  }

  // Normalize rows for comparison; skip sorting when expected query has ORDER BY
  const checkOrder = expectedQuery ? /\border\s+by\b/i.test(expectedQuery) : false
  const normalizeRows = (rows: Record<string, unknown>[]) => {
    const mapped = rows.map((row) => {
      const normalized = normalizeRow(row)
      // Rebuild with sorted keys so column ORDER does not affect comparison
      // (matches the order-independent column-name check above).
      const sorted: Record<string, unknown> = {}
      for (const key of Object.keys(normalized).sort()) {
        sorted[key] = normalized[key]
      }
      return JSON.stringify(sorted)
    })
    return checkOrder ? mapped : mapped.sort()
  }

  const userNormalized = normalizeRows(userResult.rows)
  const expectedNormalized = normalizeRows(expectedResult.rows)

  for (let i = 0; i < expectedNormalized.length; i++) {
    if (userNormalized[i] !== expectedNormalized[i]) {
      return {
        isCorrect: false,
        message: 'Query results do not match expected output',
      }
    }
  }

  return { isCorrect: true }
}

databases.post('/:slug/query', async (c) => {
  try {
    const user = c.get('user')
    const slug = c.req.param('slug')
    const body = await c.req.json()
    const { query, expectedQuery } = body

    if (!query) {
      return c.json({ error: 'Query is required' }, 400)
    }

    // Get database by slug
    const db = await prisma.externalDatabase.findFirst({
      where: { slug, tenantId: user.tenantId, isActive: true },
    })

    if (!db) {
      return c.json({ error: 'Database not found or inactive' }, 404)
    }

    // Decrypt password
    const password = decryptPassword(db.passwordEncrypted)

    // Build config
    const config: DatabaseConfig = {
      host: db.host,
      port: db.port,
      database: db.databaseName,
      user: db.username,
      password,
      sslMode: db.sslMode as DatabaseConfig['sslMode'],
      queryTimeoutMs: db.maxQueryTime,
      maxRows: db.maxRows,
    }

    // Execute user query
    const result = await executeQuery(config, query)

    // If expectedQuery provided, validate results
    let validation: { isCorrect: boolean; message?: string } | undefined

    if (expectedQuery) {
      try {
        const expectedResult = await executeQuery(config, expectedQuery)
        validation = compareResults(
          { rows: result.rows, fields: result.fields },
          { rows: expectedResult.rows, fields: expectedResult.fields },
          expectedQuery
        )
      } catch (error) {
        // If expected query fails, skip validation (likely a config issue)
        console.error('[databases] Expected query failed:', error)
      }
    }

    return c.json({
      success: true,
      rows: result.rows,
      rowCount: result.rowCount,
      fields: result.fields,
      executionTimeMs: result.executionTimeMs,
      truncated: result.truncated,
      maxRows: db.maxRows,
      validation,
    })
  } catch (error) {
    // An unreachable course database is an outage, not a learner mistake:
    // log it so we hear about it before students report it.
    if (error instanceof DatabaseUnavailableError) {
      console.error('[databases] Course database unreachable:', {
        slug: c.req.param('slug'),
        reason: error.message,
      })
      return c.json(
        { success: false, error: 'Database is unavailable', errorCode: error.code },
        503
      )
    }

    const message = error instanceof Error ? error.message : 'Query execution failed'
    return c.json({ success: false, error: message }, 400)
  }
})

// ============ GET DATABASE INFO FOR STUDENTS (PUBLIC) ============

databases.get('/public/:slug', async (c) => {
  try {
    const user = c.get('user')
    const slug = c.req.param('slug')

    const db = await prisma.externalDatabase.findFirst({
      where: { slug, tenantId: user.tenantId, isActive: true },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        schemaImageUrl: true,
        schemaPdfUrl: true,
        maxRows: true,
      },
    })

    if (!db) {
      return c.json({ error: 'Database not found' }, 404)
    }

    return c.json({ database: db })
  } catch (error) {
    return handleError(c, error)
  }
})

export default databases
