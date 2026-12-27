import type { SignupSource } from '@/app/lib/signup-source'

// ============ SETUP API ============

export type SetupStatus = 'no_connection' | 'no_tables' | 'no_tenant' | 'no_staff' | 'ready'

export interface SetupStatusResponse {
  status: SetupStatus
  message: string
}

export interface TenantConfig {
  name: string
  slug: string
  schoolName?: string
  schoolTagline?: string
}

export async function checkSetupStatus(): Promise<SetupStatusResponse> {
  const response = await fetch('/api/setup/status')
  if (!response.ok) {
    return { status: 'no_connection', message: 'Failed to check setup status' }
  }
  return response.json()
}

export async function runMigrations(): Promise<{ success: boolean; message?: string; error?: string }> {
  const response = await fetch('/api/setup/migrate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
  })

  const data = await response.json()
  if (!response.ok) {
    throw new Error(data.error || 'Migration failed')
  }
  return data
}

export async function seedDatabase(config?: TenantConfig): Promise<{ success: boolean; message?: string; error?: string }> {
  const response = await fetch('/api/setup/seed', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: config ? JSON.stringify(config) : undefined,
  })

  const data = await response.json()
  if (!response.ok) {
    throw new Error(data.error || 'Seed failed')
  }
  return data
}

// ============ AUTH API ============

export interface RegisterData {
  email: string
  password: string
  firstName?: string
  lastName?: string
  type?: 'staff' | 'student'
  tenantSlug?: string // Cloud edition: required for registration
  timezone?: string // IANA timezone, auto-detected from the browser
}

// Detect the browser's IANA timezone (e.g. "Europe/Moscow"), falling back to UTC.
function detectTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export interface LoginData {
  email: string
  password: string
  type?: 'staff' | 'student'
  /** With type 'student': sign in as staff when only a staff account matches. */
  staffFallback?: boolean
  locale?: string
}

export interface AuthResponse {
  message: string
  user?: {
    id: string
    email: string
    firstName?: string | null
    lastName?: string | null
    roles: string[]
  }
  // Email verification fields
  requiresVerification?: boolean
  email?: string
}

// Multi-tenant login response
export interface LoginResponse extends AuthResponse {
  requiresTenantSelection?: boolean
  tenants?: Array<{
    id: string
    slug: string
    schoolName: string
    schoolIcon?: string | null
  }>
  tempToken?: string
}

// School registration (Cloud edition)
export interface SchoolRegisterData {
  schoolName: string
  slug: string
  email: string
  password: string
  firstName?: string
  lastName?: string
  source?: SignupSource & { heardFrom?: string }
}

export interface SchoolRegisterResponse {
  message: string
  tenant?: {
    id: string
    slug: string
    schoolName: string
  }
  user?: {
    id: string
    email: string
    firstName?: string | null
    lastName?: string | null
    roles: string[]
  }
  // Email verification fields
  requiresVerification?: boolean
  email?: string
}

// Tenant verification
export interface TenantInfo {
  slug: string
  schoolName: string
  schoolIcon?: string | null
  schoolTagline?: string
}

export async function register(data: RegisterData): Promise<AuthResponse> {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ timezone: detectTimezone(), ...data, type: data.type || 'student' }),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Registration failed')
  }

  return response.json()
}

export class LoginError extends Error {
  /** Set when the account that matched is not of the type that was asked for. */
  constructor(message: string, readonly userType?: 'staff' | 'student') {
    super(message)
  }
}

export async function login(data: LoginData): Promise<AuthResponse> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ ...data, type: data.type || 'student' }),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new LoginError(error.error || 'Login failed', error.userType)
  }

  return response.json()
}

export async function logout(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  })
}

export async function checkSystemStatus(): Promise<{ isStaffRegistered: boolean }> {
  const response = await fetch('/api/auth/system-status')
  if (!response.ok) {
    throw new Error('Failed to check system status')
  }
  return response.json()
}

export function saveToken(_token: string) {
}

export function getToken(): string | null {
  return null
}

export function removeToken() {
  logout()
}

// ============ CLOUD EDITION API ============

/**
 * Login with multi-tenant support
 * May return requiresTenantSelection if user exists in multiple schools
 */
export async function loginMultiTenant(data: LoginData): Promise<LoginResponse> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ ...data, type: data.type || 'student' }),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new LoginError(error.error || 'Login failed', error.userType)
  }

  return response.json()
}

/**
 * Complete login after tenant selection
 */
export async function selectTenant(data: { tempToken: string; tenantId: string }): Promise<AuthResponse> {
  const response = await fetch('/api/cloud/auth/login/select-tenant', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(data),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Tenant selection failed')
  }

  return response.json()
}

/**
 * Register a new school (creates tenant + admin)
 */
export async function registerSchool(data: SchoolRegisterData): Promise<SchoolRegisterResponse> {
  const response = await fetch('/api/cloud/auth/school/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(data),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'School registration failed')
  }

  return response.json()
}

/**
 * Verify tenant exists by slug
 */
export async function verifyTenant(slug: string): Promise<{ exists: boolean; tenant?: TenantInfo }> {
  const response = await fetch(`/api/cloud/auth/tenant/${encodeURIComponent(slug)}`)
  return response.json()
}

/**
 * Register with tenant slug (Cloud edition)
 */
export async function registerWithTenant(data: RegisterData & { tenantSlug: string }): Promise<AuthResponse> {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify({ timezone: detectTimezone(), ...data, type: data.type || 'student' }),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Registration failed')
  }

  return response.json()
}

// ============ PASSWORD RESET API ============

export interface ForgotPasswordData {
  email: string
}

export interface ResetPasswordData {
  token: string
  password: string
}

/**
 * Error carrying the machine-readable `code` the API returns alongside the
 * human-readable message, so the UI can pick its own localized wording.
 */
export class ApiError extends Error {
  code?: string

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

/**
 * Request password reset email
 */
export async function forgotPassword(data: ForgotPasswordData): Promise<{ message: string }> {
  const response = await fetch('/api/auth/password/forgot', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new Error(error.error || 'Failed to send reset email')
  }

  return response.json()
}

/**
 * Reset password with token from email
 */
export async function resetPassword(data: ResetPasswordData): Promise<{ message: string }> {
  const response = await fetch('/api/auth/password/reset', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })

  if (!response.ok) {
    const error = await response.json()
    throw new ApiError(error.error || 'Failed to reset password', error.code)
  }

  return response.json()
}

