import { Hono } from 'hono'
import * as jwt from 'jsonwebtoken'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { prisma } from '../../lib/prisma'
import { generateToken, type UserType } from '../../lib/auth'
import { authRateLimit } from '../../middleware/rateLimit'
import { parseTenantMetadata, updateUserMetadata } from '../../lib/metadata'
import { decrypt } from '../../lib/encryption'
import { buildGoogleLinkUpdate } from '../../lib/oauth-link'
import { forgetAccountStatus } from '../../lib/account-status'
import { env } from '../../config/env'
import { getDefaultTenant, handleAuthError, type AuthContext } from './_helpers'

const OAUTH_STATE_EXPIRES_IN = '5m'

interface OAuthStatePayload {
  tenantId: string
  userType: UserType
  purpose: 'google_oauth'
  /** Set when a sibling site runs the sign-in; Google needs the same URI at code exchange */
  redirectUri?: string
  /** sha256 of the browser nonce; the nonce itself lives in an httpOnly cookie (login CSRF) */
  nonceHash: string
}

const hashNonce = (nonce: string) => createHash('sha256').update(nonce).digest()

function nonceMatches(nonce: unknown, nonceHash: unknown): boolean {
  if (typeof nonce !== 'string' || !nonce || typeof nonceHash !== 'string') return false
  const expected = Buffer.from(nonceHash, 'base64url')
  const actual = hashNonce(nonce)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

const defaultRedirectUri = () => `${env.APP_URL}/api/auth/google/callback`

/** Our own callback, or one of the sibling sites listed in OAUTH_REDIRECT_URIS. */
function resolveRedirectUri(requested: string | undefined): string | null {
  if (!requested) return defaultRedirectUri()
  if (requested === defaultRedirectUri() || env.OAUTH_REDIRECT_URIS.includes(requested)) return requested
  return null
}

const google = new Hono<AuthContext>()

// Get Google OAuth authorization URL
google.get('/authorize', async (c) => {
  try {
    const userType = (c.req.query('type') || 'student') as UserType
    if (userType !== 'staff' && userType !== 'student') {
      return c.json({ error: 'Invalid user type' }, 400)
    }

    const tenant = await getDefaultTenant()
    const tenantRecord = await prisma.tenant.findUnique({
      where: { id: tenant.id },
      select: { metadata: true }
    })

    if (!tenantRecord) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenantRecord.metadata)

    if (!metadata.oauth?.google?.enabled || !metadata.oauth.google.clientId) {
      return c.json({ error: 'Google OAuth is not configured' }, 400)
    }

    const redirectUri = resolveRedirectUri(c.req.query('redirectUri'))
    if (!redirectUri) {
      return c.json({ error: 'Redirect URI is not allowed' }, 400)
    }

    const { clientId } = metadata.oauth.google

    // State JWT is bound to this browser: the web proxy keeps `nonce` in an
    // httpOnly cookie and must send it back with the callback
    const nonce = randomBytes(32).toString('base64url')
    const nonceHash = hashNonce(nonce).toString('base64url')
    const state = jwt.sign(
      { tenantId: tenant.id, userType, purpose: 'google_oauth', redirectUri, nonceHash } as OAuthStatePayload,
      env.JWT_SECRET,
      { expiresIn: OAUTH_STATE_EXPIRES_IN }
    )

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      access_type: 'offline',
      prompt: 'select_account',
    })

    const url = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`

    return c.json({ url, nonce })
  } catch (error) {
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

// Handle Google OAuth callback
google.post('/callback', authRateLimit, async (c) => {
  try {
    const body = await c.req.json()
    const { code, state, nonce } = body

    if (!code || !state || !nonce) {
      return c.json({ error: 'Missing code or state parameter' }, 400)
    }

    // Verify state JWT
    let statePayload: OAuthStatePayload
    try {
      statePayload = jwt.verify(state, env.JWT_SECRET) as OAuthStatePayload
      if (statePayload.purpose !== 'google_oauth') {
        return c.json({ error: 'Invalid state parameter' }, 400)
      }
    } catch {
      return c.json({ error: 'Invalid or expired state parameter' }, 400)
    }

    // Login CSRF: the flow must finish in the browser that started it
    if (!nonceMatches(nonce, statePayload.nonceHash)) {
      return c.json({ error: 'Invalid state parameter' }, 400)
    }

    const { tenantId, userType } = statePayload
    // State is signed by us, but the allowlist may have shrunk since it was issued
    const redirectUri = resolveRedirectUri(statePayload.redirectUri)
    if (!redirectUri) {
      return c.json({ error: 'Invalid state parameter' }, 400)
    }

    // Get tenant OAuth config
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { metadata: true, slug: true }
    })

    if (!tenant) {
      return c.json({ error: 'Tenant not found' }, 404)
    }

    const metadata = parseTenantMetadata(tenant.metadata)

    if (!metadata.oauth?.google?.enabled || !metadata.oauth.google.clientId || !metadata.oauth.google.clientSecret) {
      return c.json({ error: 'Google OAuth is not configured' }, 400)
    }

    if (!env.ENCRYPTION_KEY) {
      return c.json({ error: 'Server configuration error' }, 500)
    }

    const clientId = metadata.oauth.google.clientId
    const clientSecret = decrypt(metadata.oauth.google.clientSecret, env.ENCRYPTION_KEY)

    // Exchange authorization code for tokens
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    })

    if (!tokenResponse.ok) {
      console.error('Google token exchange failed:', await tokenResponse.text())
      return c.json({ error: 'Failed to authenticate with Google' }, 400)
    }

    const tokenData = await tokenResponse.json() as { access_token: string }

    // Fetch user profile from Google
    const profileResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    })

    if (!profileResponse.ok) {
      console.error('Google profile fetch failed:', await profileResponse.text())
      return c.json({ error: 'Failed to fetch Google profile' }, 400)
    }

    const profile = await profileResponse.json() as {
      id: string
      email: string
      verified_email?: boolean
      name?: string
      given_name?: string
      family_name?: string
      picture?: string
    }

    if (!profile.email) {
      return c.json({ error: 'no_email', message: 'Google account has no email' }, 400)
    }

    // Accounts are matched by email, so an unverified Google email must never sign in
    if (profile.verified_email !== true) {
      return c.json({ error: 'email_not_verified', message: 'Google account email is not verified' }, 403)
    }

    const email = profile.email.toLowerCase()

    /** Once an account is linked to a Google account, only that Google account (sub) may use it */
    const linkedToOtherGoogleAccount = (metadata: unknown) => {
      const linkedId = (metadata as { oauthProvider?: string; oauthId?: string } | null)?.oauthId
      const provider = (metadata as { oauthProvider?: string } | null)?.oauthProvider
      return provider === 'google' && typeof linkedId === 'string' && linkedId !== profile.id
    }

    // Find or create user
    let userId: string
    let roles: string[] = []

    if (userType === 'staff') {
      // Staff must already exist
      const staff = await prisma.staff.findUnique({
        where: { tenantId_email: { tenantId, email } }
      })

      if (!staff) {
        return c.json({ error: 'staff_not_found', message: 'No staff account found with this email' }, 403)
      }

      if (!staff.isActive) {
        return c.json({ error: 'account_deactivated', message: 'Account is deactivated' }, 403)
      }

      if (linkedToOtherGoogleAccount(staff.metadata)) {
        return c.json({ error: 'oauth_account_mismatch', message: 'Account is linked to a different Google account' }, 403)
      }

      // Update OAuth metadata and avatar
      await prisma.staff.update({
        where: { id: staff.id },
        data: {
          lastLoginAt: new Date(),
          ...(profile.picture && !staff.avatarUrl ? { avatarUrl: profile.picture } : {}),
          metadata: updateUserMetadata(staff.metadata, {
            oauthProvider: 'google',
            oauthId: profile.id,
          })
        }
      })

      userId = staff.id
      roles = staff.roles.map(r => r.toString())
    } else {
      // Student: find or create
      let student = await prisma.student.findUnique({
        where: { tenantId_email: { tenantId, email } }
      })

      if (student) {
        if (student.status !== 'active') {
          return c.json({ error: 'account_deactivated', message: 'Account is deactivated' }, 403)
        }

        if (linkedToOtherGoogleAccount(student.metadata)) {
          return c.json({ error: 'oauth_account_mismatch', message: 'Account is linked to a different Google account' }, 403)
        }

        const linkUpdate = buildGoogleLinkUpdate(student.metadata, profile.id)
        // Link Google and mark the email verified. If the record was never
        // verified, whoever created it may not be this person: its password
        // is dropped and older sessions revoked (see lib/oauth-link.ts). Only
        // this tenant's record is touched.
        await prisma.student.update({
          where: { id: student.id },
          data: {
            ...(profile.picture && !student.avatarUrl ? { avatarUrl: profile.picture } : {}),
            ...linkUpdate,
          }
        })
        if (linkUpdate.passwordChangedAt) {
          forgetAccountStatus(student.id, 'student')
        }

        userId = student.id
      } else {
        // Create new student
        student = await prisma.student.create({
          data: {
            email,
            firstName: profile.given_name || profile.name?.split(' ')[0] || null,
            lastName: profile.family_name || null,
            avatarUrl: profile.picture || null,
            tenantId,
            status: 'active',
            metadata: {
              oauthProvider: 'google',
              oauthId: profile.id,
              emailVerified: true,
              emailVerifiedAt: new Date().toISOString(),
            },
          }
        })

        // Auto-enroll in public courses (same logic as register.ts)
        const publicCourses = await prisma.course.findMany({
          where: {
            tenantId,
            isPublic: true,
            isActive: true,
          },
          select: { id: true }
        })

        if (publicCourses.length > 0) {
          await prisma.enrollment.createMany({
            data: publicCourses.map(course => ({
              studentId: student!.id,
              courseId: course.id,
              status: 'active' as const,
              startedAt: new Date(),
            })),
            skipDuplicates: true,
          })
        }

        userId = student.id
      }

      roles = ['student']
    }

    const token = generateToken(
      userId,
      email,
      roles,
      tenantId,
      tenant.slug,
      userType
    )

    return c.json({
      message: 'Login successful',
      user: {
        id: userId,
        email,
        firstName: profile.given_name || profile.name?.split(' ')[0] || null,
        lastName: profile.family_name || null,
        roles,
        tenantId,
      },
      token,
    })
  } catch (error) {
    console.error('Google OAuth callback error:', error)
    const { error: errorMessage, status } = handleAuthError(error)
    return c.json({ error: errorMessage }, status as 500)
  }
})

export default google
