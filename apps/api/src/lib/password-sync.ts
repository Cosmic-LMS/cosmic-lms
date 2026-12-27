import type { PrismaClient } from '@prisma/client'

type AccountKind = 'staff' | 'student'

/**
 * One person can hold both a staff and a student account in the same school —
 * same email, two rows. Login checks staff first, while services that only know
 * students (external services that authenticate against the student row, e.g. training stands) read the
 * student row. Writing a new password to just one of them left the other on the
 * old one, so the same credentials worked on the platform and failed on a stand.
 *
 * After a password is stored on `account`, this copies the hash to its twin in
 * the other table. Scoped to the account's tenant: in the cloud edition the same
 * email can belong to other schools, whose passwords are not ours to change.
 */
export async function syncPasswordToTwin(
  db: Pick<PrismaClient, 'staff' | 'student'>,
  account: { kind: AccountKind; tenantId: string; email: string },
  passwordHash: string,
  passwordChangedAt?: Date
): Promise<void> {
  const where = {
    tenantId: account.tenantId,
    email: { equals: account.email, mode: 'insensitive' as const },
  }
  // The twin shares the credentials, so its old sessions are revoked as well
  const data = passwordChangedAt ? { passwordHash, passwordChangedAt } : { passwordHash }

  if (account.kind === 'staff') {
    await db.student.updateMany({ where, data })
  } else {
    await db.staff.updateMany({ where, data })
  }
}

/**
 * Cloud edition: joining another school copies the account, password hash
 * included (cloud/api/lib/multi-tenant.ts). Those copies are the same person
 * with the same credentials, but they live in other tenants, so the twin sync
 * above never reaches them — after a password change in school A, the old
 * password kept working in school B and B's sessions were never revoked.
 *
 * Rows are matched by email AND by the exact previous hash. Hashes are salted,
 * so an identical hash can only be a copy of this very credential; an
 * unrelated account that merely shares the email (someone else's school,
 * different password) is never touched. No-op when the account had no
 * password before, and in a single-tenant install.
 */
export async function syncPasswordToCopies(
  db: Pick<PrismaClient, 'staff' | 'student'>,
  account: { email: string; previousPasswordHash: string | null | undefined },
  passwordHash: string,
  passwordChangedAt: Date
): Promise<void> {
  if (!account.previousPasswordHash) return

  const where = {
    email: { equals: account.email, mode: 'insensitive' as const },
    passwordHash: account.previousPasswordHash,
  }
  const data = { passwordHash, passwordChangedAt }

  await db.staff.updateMany({ where, data })
  await db.student.updateMany({ where, data })
}
