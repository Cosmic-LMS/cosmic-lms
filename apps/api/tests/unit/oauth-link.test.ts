import { describe, it, expect } from 'bun:test'
import { readFileSync } from 'fs'
import { join } from 'path'
import { buildGoogleLinkUpdate } from '../../src/lib/oauth-link'
import { getVerificationStatus } from '../../src/lib/email-verification'
import { isTokenRevoked } from '../../src/lib/account-status'

// H2: Google pre-hijacking. An attacker self-registers victim@gmail.com with
// their own password (record stays pending). When the real owner signs in with
// Google, the record must not keep the attacker's password.

const NOW = new Date('2026-11-18T10:00:00.000Z')

describe('buildGoogleLinkUpdate', () => {
  it('pending record: password dropped, sessions revoked, verification token cleared', () => {
    const attackerCreated = {
      emailVerified: false,
      emailVerificationToken: 'tok',
      emailVerificationExpiresAt: '2026-11-19T00:00:00.000Z',
      locale: 'ru',
    }
    const update = buildGoogleLinkUpdate(attackerCreated, 'google-sub-1', NOW)

    expect(update.passwordHash).toBeNull()
    expect(update.passwordChangedAt).toEqual(NOW)
    expect(update.metadata).toEqual({
      locale: 'ru',
      oauthProvider: 'google',
      oauthId: 'google-sub-1',
      emailVerified: true,
      emailVerifiedAt: NOW.toISOString(),
    })
    expect('emailVerificationToken' in update.metadata).toBe(false)
    expect(getVerificationStatus(update.metadata as any)).toBe('verified')
    // a session the attacker somehow held from before the link is revoked
    expect(isTokenRevoked(Math.floor(NOW.getTime() / 1000) - 60, update.passwordChangedAt!.getTime())).toBe(true)
  })

  it('verified record keeps its password', () => {
    const update = buildGoogleLinkUpdate({ emailVerified: true, emailVerifiedAt: '2026-01-01T00:00:00.000Z' }, 'g1', NOW)
    expect('passwordHash' in update).toBe(false)
    expect('passwordChangedAt' in update).toBe(false)
    expect(update.metadata.oauthId).toBe('g1')
    expect(update.metadata.emailVerified).toBe(true)
  })

  it('legacy record (created before verification existed) keeps its password', () => {
    for (const legacy of [null, {}, { locale: 'en' }]) {
      const update = buildGoogleLinkUpdate(legacy as any, 'g1', NOW)
      expect('passwordHash' in update).toBe(false)
      expect(update.metadata.emailVerified).toBe(true)
    }
  })
})

describe('google callback uses it for existing students', () => {
  const source = readFileSync(join(import.meta.dir, '../../src/routes/auth/google.ts'), 'utf8')
  it('existing-student branch writes buildGoogleLinkUpdate and scopes the write to that record', () => {
    expect(source).toContain('const linkUpdate = buildGoogleLinkUpdate(student.metadata, profile.id)')
    expect(source).toContain('where: { id: student.id }')
    // no bulk "mark verified" across tenants
    expect(source).not.toMatch(/student\.updateMany/)
  })
})
