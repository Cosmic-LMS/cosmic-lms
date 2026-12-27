import { prisma } from './prisma'
import type { UserType } from './auth'

// A JWT stays valid for days and the web app slides it forward, so login-time
// checks alone never evict a deactivated account. authMiddleware asks here on
// every request; the short cache keeps that to one lookup per user per minute,
// which is also the worst-case delay before a deactivation, role change or
// password change takes effect on another API instance (this instance applies
// it at once via forgetAccountStatus).
const CACHE_TTL_MS = 60 * 1000
const MAX_CACHE_ENTRIES = 10_000

export interface AccountState {
  active: boolean
  /** Current roles from the DB (staff: their roles; student: ['student']) */
  roles: string[]
  tenantId: string | null
  /** Epoch ms of the last password change/reset, or null */
  passwordChangedAt: number | null
}

const INACTIVE: AccountState = { active: false, roles: [], tenantId: null, passwordChangedAt: null }

const cache = new Map<string, { state: AccountState; expiresAt: number }>()

function cacheKey(userId: string, userType: UserType) {
  return `${userType}:${userId}`
}

export async function getAccountState(userId: string, userType: UserType): Promise<AccountState> {
  const key = cacheKey(userId, userType)
  const cached = cache.get(key)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.state
  }

  let state: AccountState
  if (userType === 'staff') {
    const staff = await prisma.staff.findUnique({
      where: { id: userId },
      select: { isActive: true, roles: true, tenantId: true, passwordChangedAt: true },
    })
    state = staff
      ? {
          active: staff.isActive === true,
          roles: staff.roles.map((r) => r.toString()),
          tenantId: staff.tenantId,
          passwordChangedAt: staff.passwordChangedAt ? staff.passwordChangedAt.getTime() : null,
        }
      : INACTIVE
  } else {
    // Same rule as login: only `active` students may sign in
    const student = await prisma.student.findUnique({
      where: { id: userId },
      select: { status: true, tenantId: true, passwordChangedAt: true },
    })
    state = student
      ? {
          active: student.status === 'active',
          roles: ['student'],
          tenantId: student.tenantId,
          passwordChangedAt: student.passwordChangedAt ? student.passwordChangedAt.getTime() : null,
        }
      : INACTIVE
  }

  if (cache.size >= MAX_CACHE_ENTRIES) {
    cache.clear()
  }
  cache.set(key, { state, expiresAt: Date.now() + CACHE_TTL_MS })
  return state
}

export async function isAccountActive(userId: string, userType: UserType): Promise<boolean> {
  return (await getAccountState(userId, userType)).active
}

/**
 * True when a token issued at `iatSeconds` predates the account's last
 * password change. JWT iat has second precision, so a token issued in the same
 * second as the change is still accepted (the new token handed out by the
 * change itself falls in that second).
 */
export function isTokenRevoked(iatSeconds: number | undefined, passwordChangedAt: number | null): boolean {
  if (!passwordChangedAt) return false
  if (typeof iatSeconds !== 'number') return true
  return iatSeconds < Math.floor(passwordChangedAt / 1000)
}

// Call after changing an account's status, roles or password so this instance
// applies it at once
export function forgetAccountStatus(userId: string, userType: UserType) {
  cache.delete(cacheKey(userId, userType))
}
