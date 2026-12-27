/**
 * Environment variables validation for Next.js
 * All environment variables must be set - no defaults allowed
 */

function requireEnv(key: string): string {
  const value = process.env[key]
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${key}\n` +
      `Please set it in your .env.local file or environment.\n` +
      `Note: Public variables must start with NEXT_PUBLIC_`
    )
  }
  return value
}

export const env = {
  // API Configuration
  NEXT_PUBLIC_API_URL: requireEnv('NEXT_PUBLIC_API_URL'),

  // Internal API URL for server-side requests (e.g. inside Docker network)
  // Falls back to NEXT_PUBLIC_API_URL if not set
  API_URL_INTERNAL: process.env.API_URL_INTERNAL || requireEnv('NEXT_PUBLIC_API_URL'),

  // Environment
  NODE_ENV: process.env.NODE_ENV || 'development',
} as const

if (typeof window === 'undefined') {
  console.log('✅ Environment variables validated')
}

