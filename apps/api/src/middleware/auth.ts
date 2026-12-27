import { Context, Next } from 'hono'
import { createMiddleware } from 'hono/factory'
import { getCookie } from 'hono/cookie'
import { verifyToken } from '../lib/auth'
import { getAccountState, isTokenRevoked } from '../lib/account-status'
import { UserContext } from '../types/hono'

export const authMiddleware = createMiddleware<{ Variables: { user: UserContext; apiKeyAuth?: boolean; tenantId?: string } }>(async (c, next) => {
  // Skip JWT auth if already authenticated via API key
  if (c.get('apiKeyAuth') === true) {
    return next()
  }

  const authHeader = c.req.header('Authorization')
  let token: string | undefined

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const parts = authHeader.split(' ')
    if (parts.length === 2) {
      token = parts[1]
    }
  }

  if (!token) {
    token = getCookie(c, 'auth_token')
  }

  if (!token) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  const decoded = verifyToken(token)

  // Only real session tokens: other JWTs signed with the same secret lack these
  if (!decoded || typeof decoded.userId !== 'string' || !Array.isArray(decoded.roles)) {
    return c.json({ error: 'Invalid token' }, 401)
  }

  const type = decoded.userType || (decoded.roles.includes('admin') || decoded.roles.includes('teacher') ? 'staff' : 'student')

  const account = await getAccountState(decoded.userId, type)
  if (!account.active) {
    return c.json({ error: 'Account deactivated', code: 'ACCOUNT_DEACTIVATED' }, 401)
  }

  // A password change/reset revokes every token issued before it
  if (isTokenRevoked(decoded.iat, account.passwordChangedAt)) {
    return c.json({ error: 'Session expired', code: 'TOKEN_REVOKED' }, 401)
  }

  // The account must still live in the tenant the token names
  if (account.tenantId && account.tenantId !== decoded.tenantId) {
    return c.json({ error: 'Invalid token' }, 401)
  }

  c.set('user', {
    id: decoded.userId,
    userId: decoded.userId,
    email: decoded.email,
    // Roles come from the DB (cached ≤60s), not the token: a demoted admin
    // must lose access without waiting for the token to expire.
    roles: account.roles,
    tenantId: decoded.tenantId,
    tenantSlug: decoded.tenantSlug,
    type
  })

  await next()
})

export const requireAdmin = createMiddleware<{ Variables: { user: UserContext } }>(async (c, next) => {
  const user = c.get('user')

  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401)
  }

  if (!user.roles.includes('admin')) {
    return c.json({ error: 'Forbidden: Admin role required' }, 403)
  }

  await next()
})

export const requireEditorAccess = createMiddleware<{ Variables: { user: UserContext } }>(async (c, next) => {
  const user = c.get('user')
  const roles: string[] = Array.isArray(user?.roles) ? user.roles : []

  if (!roles.includes('admin') && !roles.includes('teacher')) {
    return c.json({ error: 'Access denied. Admin or teacher role required.' }, 403)
  }

  await next()
})
