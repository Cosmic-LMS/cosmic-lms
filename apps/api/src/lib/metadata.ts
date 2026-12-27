import { Prisma } from '@prisma/client'

/**
 * User metadata structure stored in Student/Staff metadata JSONB field
 */
export interface UserMetadata {
  // Email verification
  emailVerified?: boolean
  emailVerifiedAt?: string // ISO date
  emailVerificationToken?: string
  emailVerificationExpiresAt?: string // ISO date

  // Password reset
  passwordResetToken?: string
  passwordResetExpiresAt?: string // ISO date

  // OAuth provider info
  oauthProvider?: 'google'
  oauthId?: string

  // IANA timezone name (e.g. "Europe/Moscow") for rendering notification dates
  // in the user's local time. Fallback chain: user → tenant → UTC.
  timezone?: string

  // Future extensions (no migrations needed)
  preferences?: Record<string, any>
  lastLoginAt?: string
}

export interface SchoolAnnouncement {
  id: string // changing it re-shows the banner to students who dismissed the previous one
  title: string
  text?: string
  ctaLabel?: string
  ctaUrl?: string // absolute https URL
  startsAt: string // ISO date
  endsAt: string // ISO date
}

/**
 * Tenant metadata structure stored in Tenant metadata JSONB field
 */
export interface TenantMetadata {
  // Default IANA timezone for the school. Used when a user has no personal
  // timezone set. Fallback chain: user → tenant → UTC.
  timezone?: string

  // Logo variant for the light theme (dark text on a transparent background).
  // The main `schoolLogo` column holds the dark-theme logo; this one is optional.
  schoolLogoLight?: string | null

  // SMTP configuration for Community Edition
  smtp?: {
    host: string
    port: number
    secure: boolean
    user: string
    password: string // encrypted with ENCRYPTION_KEY
    from: string
  }

  // S3-compatible storage configuration (Community Edition)
  storage?: {
    provider: 's3' | 'minio' | 'r2' | 'do_spaces' | 'beget'
    endpoint: string
    region: string
    bucket: string
    accessKeyId: string
    secretAccessKey: string // encrypted with ENCRYPTION_KEY
    publicUrl?: string
    imageProcessing?: {
      enabled: boolean
      maxWidth?: number
      maxHeight?: number
      quality?: number
      generateWebp?: boolean
      generateThumbnails?: boolean
      thumbnailSize?: number
    }
  }

  // Bunny Stream video hosting (Community Edition)
  bunny?: {
    libraryId: string // Video Library ID
    apiKey: string // encrypted with ENCRYPTION_KEY
    pullZone: string // CDN hostname (xxx.b-cdn.net)
    // Bunny signs webhooks with the library's read-only key, so verifying one
    // means having that key on hand. Encrypted like apiKey. Optional because
    // libraries provisioned before webhooks existed do not have it stored —
    // the webhook handler backfills it from the account API on first use.
    readOnlyApiKey?: string // encrypted with ENCRYPTION_KEY
  }

  // Billing configuration (Cloud Edition)
  billing?: {
    tier: 'free' | 'indie' | 'pro' // Current billing tier
    lemonSqueezyCustomerId?: string // LemonSqueezy customer ID
    subscriptionId?: string // LemonSqueezy subscription ID
    subscriptionItemId?: string // Required for usage-based billing
    subscriptionStatus?:
      | 'on_trial'
      | 'active'
      | 'paused'
      | 'past_due'
      | 'unpaid'
      | 'cancelled'
      | 'expired'
    currentPeriodEnd?: string // ISO date for subscription renewal
  }

  // Onboarding state
  onboardingDismissed?: boolean

  // API Key for external integrations (e.g., payment webhooks)
  apiKey?: {
    hash: string // bcrypt hash of the key
    prefix: string // e.g., "sk_abc...xyz" for display
    lookupPrefix: string // first 12 chars after sk_ for fast indexed lookup
    createdAt: string // ISO date
  }

  // Certificates configuration
  certificates?: {
    enabled: boolean
    minProgressPercent: number // default: 80
    allowStudentGeneration: boolean // default: true
    signatureType: 'text' | 'image'
    signatureText?: string // e.g. "Director, John Doe"
    signatureImageUrl?: string
    customLogoUrl?: string // if different from schoolLogo
    illustrationUrl?: string // optional illustration (e.g. character image), not exposed in UI
  }

  // Public registration settings
  // When false, the "Register" button is hidden on the login page
  // Students can only be added manually by admin
  publicRegistrationEnabled?: boolean // default: true

  // Analytics counters (Google Analytics, Yandex Metrika)
  analytics?: {
    googleAnalyticsId?: string  // "G-XXXXXXXXXX"
    yandexMetrikaId?: string    // "12345678"
  }

  // Chat widget embed code (Jivo, Tawk.to, etc.)
  chatWidget?: {
    code: string
  }

  // Support contact links shown in tutor chat widget
  supportLinks?: {
    name?: string // support person name, e.g. "Никита"
    title?: string // subtitle, e.g. "Служба поддержки"
    avatarUrl?: string // support person avatar
    telegram?: { url: string; label: string }
    vk?: { url: string; label: string }
  }

  // Telegram bot integration (homework notifications)
  telegram?: {
    // Absent when only supportChatId is set (notification bot removed)
    botToken?: string // encrypted with ENCRYPTION_KEY
    botUsername?: string
    supportChatId?: number // Telegram chat ID where support messages are forwarded
  }

  // Separate Telegram bot for support chat (student ↔ admin)
  supportBot?: {
    botToken: string // encrypted with ENCRYPTION_KEY
    botUsername: string
  }

  // VK community integration — community messages join the support chat as a
  // third channel alongside the web widget and Telegram
  vk?: {
    groupToken: string // community access token, encrypted with ENCRYPTION_KEY
    groupId?: number
    confirmationString?: string // echoed back on Callback API "confirmation"
    secret?: string // Callback API secret key, checked on every request
  }

  // OAuth configuration
  oauth?: {
    google?: {
      clientId: string
      clientSecret: string // encrypted with ENCRYPTION_KEY
      enabled: boolean
    }
  }

  // School locale for server-side messages (telegram notifications, emails)
  locale?: 'ru' | 'en'

  // Time-boxed banner on the student dashboard (sales, launches, maintenance).
  // Content is the school's own text, so it lives here rather than in i18n.
  announcement?: SchoolAnnouncement

  // Future extensions
  branding?: Record<string, any>

  // Plugin metadata (payments, etc.) — stored as generic JSON, typed in plugin packages
  [key: string]: unknown
}

/**
 * Parse metadata from Prisma JSON value
 */
export function parseUserMetadata(json: Prisma.JsonValue | null): UserMetadata {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return {}
  }
  return json as UserMetadata
}

/**
 * Parse tenant metadata from Prisma JSON value
 */
export function parseTenantMetadata(json: Prisma.JsonValue | null | undefined): TenantMetadata {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return {}
  }
  return json as TenantMetadata
}

/**
 * Update user metadata with new values (merges with existing)
 */
export function updateUserMetadata(
  current: Prisma.JsonValue | null,
  updates: Partial<UserMetadata>
): Prisma.JsonObject {
  const parsed = parseUserMetadata(current)
  return { ...parsed, ...updates } as Prisma.JsonObject
}

/**
 * Update tenant metadata with new values (merges with existing)
 */
export function updateTenantMetadata(
  current: Prisma.JsonValue | null,
  updates: Partial<TenantMetadata>
): Prisma.JsonObject {
  const parsed = parseTenantMetadata(current)
  return { ...parsed, ...updates } as Prisma.JsonObject
}

/**
 * Check if a token is valid (exists and not expired)
 */
export function isTokenValid(token: string | undefined, expiresAt: string | undefined): boolean {
  if (!token || !expiresAt) {
    return false
  }
  return new Date(expiresAt) > new Date()
}
