import type { Prisma } from '@prisma/client'
import { getVerificationStatus } from './email-verification'
import { parseUserMetadata } from './metadata'

/**
 * What to write when a Google sign-in lands on an EXISTING student record.
 *
 * Account pre-hijacking: anyone can self-register `victim@gmail.com` with a
 * password of their choosing. The record stays `pending` (they cannot confirm
 * the email), but if the real owner later signs in with Google, the record is
 * found by email and marked verified — and the attacker's password would start
 * working on the victim's account.
 *
 * So when Google proves ownership of a record that was never verified, the
 * credentials set by whoever created it are discarded: the password is
 * removed, sessions issued before now are revoked, and the outstanding
 * verification token is cleared. Verified and legacy records keep their
 * password — there the owner set it.
 */
export function buildGoogleLinkUpdate(
  currentMetadata: Prisma.JsonValue | null,
  googleId: string,
  now: Date = new Date()
): {
  metadata: Prisma.JsonObject
  passwordHash?: null
  passwordChangedAt?: Date
} {
  const parsed = parseUserMetadata(currentMetadata)
  const wasUnverified = getVerificationStatus(parsed) === 'pending'

  const { emailVerificationToken: _token, emailVerificationExpiresAt: _expires, ...rest } = parsed
  const metadata = {
    ...(wasUnverified ? rest : parsed),
    oauthProvider: 'google',
    oauthId: googleId,
    emailVerified: true,
    emailVerifiedAt: now.toISOString(),
  } as Prisma.JsonObject

  return wasUnverified ? { metadata, passwordHash: null, passwordChangedAt: now } : { metadata }
}
