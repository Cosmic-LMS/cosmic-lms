import path from 'path'
import { paths } from '../lib/paths'

const isTest = process.env.NODE_ENV === 'test'

function requireEnv(key: string): string {
  const value = process.env[key]
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`)
  }
  return value
}

function requireEnvInt(key: string): number {
  const value = requireEnv(key)
  const parsed = parseInt(value, 10)
  if (isNaN(parsed)) {
    throw new Error(`Invalid value for environment variable ${key}: "${value}". Expected a valid integer.`)
  }
  return parsed
}

function requireEnvArray(key: string, separator = ','): string[] {
  const value = requireEnv(key)
  return value.split(separator).map(s => s.trim()).filter(Boolean)
}

let _databaseUrl: string | null = null

// Values that ship in example/config files. Anyone who copied one verbatim has
// a publicly known secret, so refuse to start rather than sign forgeable JWTs.
const KNOWN_EXAMPLE_JWT_SECRETS = new Set([
  'your-secret-key-change-in-production',
  'your-very-secure-jwt-secret-at-least-32-characters-long', // apps/api/.env.example
])
const KNOWN_TEST_JWT_SECRETS = new Set([
  'test-secret-key-at-least-32-characters-long', // CI
  'test-jwt-secret-for-unit-testing-minimum-32-chars', // tests/setup.ts
])
const KNOWN_EXAMPLE_ENCRYPTION_KEYS = new Set([
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef', // apps/api/.env.example
])

const SECRET_HINT = 'Generate a secure secret: openssl rand -base64 32'

export function validateJwtSecret(secret: string, nodeEnv: string | undefined): string {
  if (
    KNOWN_EXAMPLE_JWT_SECRETS.has(secret) ||
    secret.startsWith('change-me') ||
    secret.startsWith('your-')
  ) {
    throw new Error(`JWT_SECRET must be changed from the example value. ${SECRET_HINT}`)
  }
  if (nodeEnv === 'production' && KNOWN_TEST_JWT_SECRETS.has(secret)) {
    throw new Error(`JWT_SECRET is a test value and must not be used in production. ${SECRET_HINT}`)
  }
  if (secret.length < 32) {
    throw new Error(`JWT_SECRET must be at least 32 characters long (current: ${secret.length}). ${SECRET_HINT}`)
  }
  if (new Set(secret).size < 8) {
    throw new Error(`JWT_SECRET has too little entropy. ${SECRET_HINT}`)
  }
  return secret
}

/**
 * ENCRYPTION_KEY protects stored provider credentials (SMTP, S3, Bunny,
 * Telegram, payment providers). It is optional for a minimal install, but if
 * present it must be usable — a malformed key used to surface only when a
 * credential was first saved or read. Same decoding rule as lib/encryption.ts:
 * 64 hex chars, or base64 of 32 bytes.
 */
export function validateEncryptionKey(key: string, nodeEnv: string | undefined): string {
  if (!key) return ''
  const hexOk = /^[0-9a-fA-F]{64}$/.test(key)
  const b64Ok = !hexOk && Buffer.from(key, 'base64').length === 32
  if (!hexOk && !b64Ok) {
    throw new Error('ENCRYPTION_KEY must be 32 bytes: 64 hex chars (openssl rand -hex 32) or base64 (openssl rand -base64 32)')
  }
  if (nodeEnv === 'production' && KNOWN_EXAMPLE_ENCRYPTION_KEYS.has(key.toLowerCase())) {
    throw new Error('ENCRYPTION_KEY must be changed from the example value: openssl rand -hex 32')
  }
  return key
}

// Cloud configuration type
// The validation logic lives in cloud/api/config/env.ts, which returns a
// superset of this shape (resolved STORAGE_/EMAIL_/VIDEO_DRIVER, REGION, S3_*,
// SMTP). With STORAGE_DRIVER=s3-compatible / EMAIL_DRIVER=smtp the AWS_* fields
// are empty strings; SES_FROM_EMAIL always holds the sender for the active
// email driver.
export type CloudConfig = {
  AWS_REGION: string
  AWS_ACCESS_KEY_ID: string
  AWS_SECRET_ACCESS_KEY: string
  SES_FROM_EMAIL: string
  S3_BUCKET: string
  CLOUDFRONT_URL?: string
  // Bunny Stream (video hosting)
  BUNNY_ACCOUNT_API_KEY?: string // Account-level API key (for creating libraries)
  BUNNY_LIBRARY_ID?: string // Default library (fallback for legacy)
  BUNNY_API_KEY?: string // Default library API key (fallback for legacy)
  BUNNY_PULL_ZONE?: string
}

/**
 * Validate cloud configuration at startup
 * Only called when CLOUD_EDITION=true
 *
 * Delegates to the cloud module: which variables are required depends on the
 * selected drivers (STORAGE_DRIVER, EMAIL_DRIVER, ...), and that knowledge
 * belongs to cloud, not core (PET-66). Synchronous require because env is
 * evaluated at import time.
 */
function validateCloudConfig(): CloudConfig | null {
  const isCloudEdition = process.env.CLOUD_EDITION === 'true'

  if (!isCloudEdition) {
    return null
  }

  let cloudEnvModule: { validateCloudConfig: () => CloudConfig }
  try {
    cloudEnvModule = require(path.join(paths.CLOUD_CONFIG, 'env.ts'))
  } catch (error) {
    throw new Error(
      `CLOUD_EDITION=true but the cloud module could not be loaded from ${paths.CLOUD_CONFIG}: ${
        error instanceof Error ? error.message : String(error)
      }`
    )
  }
  return cloudEnvModule.validateCloudConfig()
}

export const env = {
  get DATABASE_URL(): string {
    if (_databaseUrl === null) {
      _databaseUrl = isTest
        ? requireEnv('TEST_DATABASE_URL')
        : requireEnv('DATABASE_URL')
    }
    return _databaseUrl
  },

  JWT_SECRET: validateJwtSecret(requireEnv('JWT_SECRET'), process.env.NODE_ENV),

  PORT: requireEnvInt('PORT'),
  ALLOWED_ORIGINS: requireEnvArray('ALLOWED_ORIGINS'),

  NODE_ENV: process.env.NODE_ENV || 'development',

  // ============ CLOUD EDITION ============
  CLOUD_EDITION: process.env.CLOUD_EDITION === 'true',

  // Cloud configuration (validated at startup if CLOUD_EDITION=true)
  cloud: validateCloudConfig(),

  // ============ EMAIL CONFIGURATION ============
  // Community Edition: Encryption key for storing SMTP password in DB.
  // Optional, but when set it must be a valid 32-byte key (validated at startup).
  ENCRYPTION_KEY: validateEncryptionKey(process.env.ENCRYPTION_KEY || '', process.env.NODE_ENV),

  // Application URL (for email links)
  APP_URL: (() => {
    const url = process.env.APP_URL || 'http://localhost:3000'
    // Ensure URL has protocol (default to https for non-localhost)
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      return url.includes('localhost') ? `http://${url}` : `https://${url}`
    }
    return url
  })(),

  // Extra OAuth callback URLs besides APP_URL's own, for sibling sites that run
  // the sign-in themselves (e.g. a marketing site's checkout). Comma-separated,
  // exact match: https://www.example.com/api/auth/google/callback
  OAUTH_REDIRECT_URIS: (process.env.OAUTH_REDIRECT_URIS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean),

  // ============ VIDEO WEBHOOKS ============
  // Where this API answers from, e.g. https://api.cosmiclms.app. Needed because
  // a provisioned Bunny library has to be told where to send encoding events,
  // and that address is the API's, not APP_URL's. Without it libraries are
  // created without a webhook and videos never report that they finished.
  API_PUBLIC_URL: process.env.API_PUBLIC_URL || '',
} as const

