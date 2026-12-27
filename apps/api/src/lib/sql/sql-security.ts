import { encrypt, decrypt } from '../encryption'

// Lazy-load pg to avoid import issues in unit tests
let pgModule: typeof import('pg') | null = null

async function getPg(): Promise<typeof import('pg')> {
  if (!pgModule) {
    pgModule = await import('pg')
  }
  return pgModule
}

// Lazy-load env to avoid initialization issues in tests
function getEncryptionKey(): string {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { env } = require('../../config/env')
  const key = env.ENCRYPTION_KEY
  if (!key || key.length < 32) {
    throw new Error('ENCRYPTION_KEY must be configured (at least 32 characters) to use external databases')
  }
  return key
}

/**
 * Parsed database connection info from URL
 */
export interface ParsedDatabaseUrl {
  host: string
  port: number
  database: string
  user: string
  password: string
  sslMode: 'disable' | 'prefer' | 'require'
}

/**
 * Parse a PostgreSQL connection URL into components
 * Supports formats:
 * - postgresql://user:password@host:port/database
 * - postgres://user:password@host:port/database?sslmode=require
 * - postgresql://user:password@host/database (default port 5432)
 */
export function parseDatabaseUrl(url: string): ParsedDatabaseUrl {
  const trimmedUrl = url.trim()

  // Validate URL format
  if (!trimmedUrl.startsWith('postgres://') && !trimmedUrl.startsWith('postgresql://')) {
    throw new Error('Invalid database URL. Must start with postgres:// or postgresql://')
  }

  try {
    const parsed = new URL(trimmedUrl)

    const host = parsed.hostname
    if (!host) {
      throw new Error('Host is required in database URL')
    }

    const port = parsed.port ? parseInt(parsed.port, 10) : 5432
    if (isNaN(port) || port < 1 || port > 65535) {
      throw new Error('Invalid port number')
    }

    const database = parsed.pathname.replace(/^\//, '')
    if (!database) {
      throw new Error('Database name is required in URL path')
    }

    const user = decodeURIComponent(parsed.username)
    if (!user) {
      throw new Error('Username is required in database URL')
    }

    const password = decodeURIComponent(parsed.password)
    if (!password) {
      throw new Error('Password is required in database URL')
    }

    // Parse sslmode from query params
    const sslModeParam = parsed.searchParams.get('sslmode') || parsed.searchParams.get('ssl')
    let sslMode: 'disable' | 'prefer' | 'require' = 'prefer'
    if (sslModeParam === 'disable' || sslModeParam === 'false') {
      sslMode = 'disable'
    } else if (sslModeParam === 'require' || sslModeParam === 'true') {
      sslMode = 'require'
    }

    return {
      host,
      port,
      database,
      user,
      password,
      sslMode,
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('Invalid URL')) {
      throw new Error('Invalid database URL format')
    }
    throw error
  }
}

// Dangerous SQL patterns that should be blocked
const DANGEROUS_PATTERNS = [
  // Data modification
  /\b(INSERT|UPDATE|DELETE|TRUNCATE|DROP|CREATE|ALTER|GRANT|REVOKE)\b/i,
  // Transaction control
  /\b(BEGIN|COMMIT|ROLLBACK|SAVEPOINT)\b/i,
  // Administrative commands
  /\b(VACUUM|ANALYZE|REINDEX|CLUSTER|COPY)\b/i,
  // PostgreSQL specific dangerous commands
  /\b(SET\s+ROLE|SET\s+SESSION|RESET)\b/i,
  // Function/procedure execution that could be dangerous
  /\b(EXECUTE|CALL|DO)\b/i,
  // File operations
  /\b(pg_read_file|pg_write_file|lo_import|lo_export)\b/i,
  // System functions
  /\b(pg_terminate_backend|pg_cancel_backend)\b/i,
  // Comment injection patterns
  /--.*$/gm,
  /\/\*[\s\S]*?\*\//g,
]

// Allowed SQL patterns (must start with SELECT or WITH for CTEs)
const ALLOWED_PATTERNS = [
  /^\s*(SELECT|WITH)\b/i,
]

export interface SqlValidationResult {
  isValid: boolean
  error?: string
}

export interface QueryResult {
  rows: Record<string, unknown>[]
  rowCount: number
  fields: { name: string; dataType: string }[]
  executionTimeMs: number
  truncated: boolean
}

export interface ConnectionTestResult {
  success: boolean
  message: string
  latencyMs?: number
  serverVersion?: string
}

export interface DatabaseConfig {
  host: string
  port: number
  database: string
  user: string
  password: string
  /**
   * Preferred way to describe TLS. `prefer` tries SSL first and falls back to
   * plaintext, matching libpq semantics. Takes precedence over `ssl`.
   */
  sslMode?: 'disable' | 'prefer' | 'require'
  /** Legacy explicit TLS setting, used when `sslMode` is not provided */
  ssl?: { rejectUnauthorized: boolean } | boolean
  connectionTimeoutMs?: number
  queryTimeoutMs?: number
  maxRows?: number
}

/**
 * Thrown when the external database cannot be reached at all (wrong host/port,
 * server down, TLS handshake refused). Distinct from a query-level failure so
 * callers can log it as an outage instead of showing the raw driver text.
 */
export class DatabaseUnavailableError extends Error {
  readonly code = 'db_unavailable'

  constructor(message: string) {
    super(message)
    this.name = 'DatabaseUnavailableError'
  }
}

// Driver/OS level failures that mean "we never got a working connection"
const CONNECTION_ERROR_PATTERNS = [
  /ECONNREFUSED/i,
  /ENOTFOUND/i,
  /EHOSTUNREACH/i,
  /ENETUNREACH/i,
  /ETIMEDOUT/i,
  /Connection terminated/i,
  /Client has encountered a connection error/i,
  /timeout exceeded when trying to connect/i,
  /does not support SSL/i,
]

export function isConnectionError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return CONNECTION_ERROR_PATTERNS.some(pattern => pattern.test(message))
}

/**
 * Validate SQL query for security
 * Only allows SELECT queries, blocks all data modification and admin commands
 */
export function validateQuery(query: string): SqlValidationResult {
  const trimmedQuery = query.trim()

  if (!trimmedQuery) {
    return { isValid: false, error: 'Query cannot be empty' }
  }

  // Check if query starts with allowed pattern
  const isAllowed = ALLOWED_PATTERNS.some(pattern => pattern.test(trimmedQuery))
  if (!isAllowed) {
    return {
      isValid: false,
      error: 'Only SELECT queries are allowed. Query must start with SELECT or WITH.'
    }
  }

  // Check for dangerous patterns
  for (const pattern of DANGEROUS_PATTERNS) {
    if (pattern.test(trimmedQuery)) {
      return {
        isValid: false,
        error: 'Query contains prohibited SQL commands. Only read-only SELECT queries are allowed.'
      }
    }
  }

  // Check for multiple statements (semicolon injection)
  // Allow semicolon only at the end of query
  const withoutTrailingSemicolon = trimmedQuery.replace(/;\s*$/, '')
  if (withoutTrailingSemicolon.includes(';')) {
    return {
      isValid: false,
      error: 'Multiple SQL statements are not allowed.'
    }
  }

  return { isValid: true }
}

/**
 * Encrypt database password for storage
 */
export function encryptPassword(password: string): string {
  return encrypt(password, getEncryptionKey())
}

/**
 * Decrypt database password from storage
 */
export function decryptPassword(encryptedPassword: string): string {
  return decrypt(encryptedPassword, getEncryptionKey())
}

type SslSetting = { rejectUnauthorized: boolean } | boolean | undefined

/**
 * TLS settings to try, in order. `prefer` means "SSL if the server offers it",
 * so it falls back to plaintext — most self-hosted course databases run without TLS.
 */
function sslCandidates(config: DatabaseConfig): SslSetting[] {
  switch (config.sslMode) {
    case 'disable':
      return [false]
    case 'require':
      return [{ rejectUnauthorized: false }]
    case 'prefer':
      return [{ rejectUnauthorized: false }, false]
    default:
      return [config.ssl === true ? { rejectUnauthorized: false } : config.ssl]
  }
}

/**
 * Create a database pool for an external database
 */
async function createPool(config: DatabaseConfig, ssl: SslSetting) {
  const pg = await getPg()

  return new pg.Pool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    ssl,
    connectionTimeoutMillis: config.connectionTimeoutMs || 5000,
    idleTimeoutMillis: 10000,
    max: 3, // Keep pool small for external DBs
  })
}

/**
 * Connect to an external database, trying each TLS candidate in turn.
 * Returns the pool alongside the client so the caller can close both.
 */
async function connect(config: DatabaseConfig) {
  const candidates = sslCandidates(config)
  let lastError: unknown

  for (const ssl of candidates) {
    const pool = await createPool(config, ssl)

    try {
      const client = await pool.connect()
      return { pool, client }
    } catch (error) {
      await pool.end().catch(() => {})
      lastError = error

      // Only a TLS-negotiation failure is worth retrying without SSL;
      // a wrong password or missing database would fail identically twice.
      if (!isConnectionError(error)) {
        throw error
      }
    }
  }

  throw lastError
}

/**
 * Test connection to an external database
 */
export async function testConnection(config: DatabaseConfig): Promise<ConnectionTestResult> {
  const startTime = Date.now()
  let pool: Awaited<ReturnType<typeof connect>>['pool'] | undefined

  try {
    const connection = await connect(config)
    pool = connection.pool
    const client = connection.client

    try {
      // Test with a simple query
      const result = await client.query('SELECT version() as version')
      const latencyMs = Date.now() - startTime
      const serverVersion = result.rows[0]?.version || 'Unknown'

      return {
        success: true,
        message: 'Connection successful',
        latencyMs,
        serverVersion: serverVersion.split(' ').slice(0, 2).join(' '), // e.g., "PostgreSQL 15.2"
      }
    } finally {
      client.release()
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown connection error'

    // Provide user-friendly error messages
    if (message.includes('ECONNREFUSED')) {
      return { success: false, message: 'Connection refused. Check host and port.' }
    }
    if (message.includes('ENOTFOUND')) {
      return { success: false, message: 'Host not found. Check the hostname.' }
    }
    if (message.includes('authentication')) {
      return { success: false, message: 'Authentication failed. Check username and password.' }
    }
    if (message.includes('does not exist')) {
      return { success: false, message: 'Database does not exist.' }
    }
    if (message.includes('timeout')) {
      return { success: false, message: 'Connection timed out.' }
    }

    return { success: false, message }
  } finally {
    await pool?.end()
  }
}

/**
 * Execute a query against an external database with security constraints
 */
export async function executeQuery(
  config: DatabaseConfig,
  query: string
): Promise<QueryResult> {
  // Validate query first
  const validation = validateQuery(query)
  if (!validation.isValid) {
    throw new Error(validation.error)
  }

  const maxRows = config.maxRows || 100
  const queryTimeoutMs = config.queryTimeoutMs || 5000

  // Wrap query with row limit if not already limited
  const limitedQuery = wrapWithLimit(query, maxRows + 1) // +1 to detect truncation

  const startTime = Date.now()
  let pool: Awaited<ReturnType<typeof connect>>['pool'] | undefined

  try {
    const connection = await connect(config)
    pool = connection.pool
    const client = connection.client

    try {
      // Set statement timeout for this query
      await client.query(`SET statement_timeout = ${queryTimeoutMs}`)

      // Set read-only transaction
      await client.query('SET TRANSACTION READ ONLY')

      const result = await client.query(limitedQuery)
      const executionTimeMs = Date.now() - startTime

      // Check if results were truncated
      const truncated = result.rows.length > maxRows
      const rows = truncated ? result.rows.slice(0, maxRows) : result.rows

      return {
        rows,
        rowCount: rows.length,
        fields: result.fields.map((f: { name: string; dataTypeID: number }) => ({
          name: f.name,
          dataType: getDataTypeName(f.dataTypeID),
        })),
        executionTimeMs,
        truncated,
      }
    } finally {
      client.release()
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Query execution failed'

    if (message.includes('statement timeout')) {
      throw new Error(`Query exceeded time limit of ${queryTimeoutMs}ms`)
    }
    if (message.includes('permission denied')) {
      throw new Error('Permission denied. The database user lacks required privileges.')
    }
    // The database itself is unreachable — not something the learner's query caused
    if (isConnectionError(error)) {
      throw new DatabaseUnavailableError(message)
    }

    throw new Error(`Query error: ${message}`)
  } finally {
    await pool?.end()
  }
}

/**
 * Wrap query with LIMIT if not already present
 */
function wrapWithLimit(query: string, limit: number): string {
  const trimmedQuery = query.trim().replace(/;\s*$/, '')

  // Check if query already has LIMIT anywhere
  if (/\bLIMIT\b/i.test(trimmedQuery)) {
    return trimmedQuery
  }

  return `${trimmedQuery} LIMIT ${limit}`
}

/**
 * Map PostgreSQL data type OIDs to human-readable names
 */
function getDataTypeName(oid: number): string {
  const typeMap: Record<number, string> = {
    16: 'boolean',
    20: 'bigint',
    21: 'smallint',
    23: 'integer',
    25: 'text',
    700: 'real',
    701: 'double precision',
    1043: 'varchar',
    1082: 'date',
    1083: 'time',
    1114: 'timestamp',
    1184: 'timestamptz',
    1700: 'numeric',
    2950: 'uuid',
    3802: 'jsonb',
    114: 'json',
  }

  return typeMap[oid] || 'unknown'
}
