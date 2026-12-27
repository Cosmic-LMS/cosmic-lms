import { describe, it, expect } from 'bun:test'
import { syncPasswordToTwin, syncPasswordToCopies } from '../../src/lib/password-sync'

function fakeDb() {
  const calls: { table: string; args: any }[] = []
  const table = (name: string) => ({
    updateMany: async (args: any) => {
      calls.push({ table: name, args })
      return { count: 1 }
    },
  })
  return { db: { staff: table('staff'), student: table('student') } as any, calls }
}

const tenantId = '00000000-0000-0000-0000-000000000001'

describe('syncPasswordToTwin', () => {
  it('copies a staff password to the student account with the same email', async () => {
    const { db, calls } = fakeDb()
    await syncPasswordToTwin(db, { kind: 'staff', tenantId, email: 'Person@Example.com' }, 'hash')

    expect(calls).toEqual([
      {
        table: 'student',
        args: {
          where: { tenantId, email: { equals: 'Person@Example.com', mode: 'insensitive' } },
          data: { passwordHash: 'hash' },
        },
      },
    ])
  })

  it('copies a student password to the staff account', async () => {
    const { db, calls } = fakeDb()
    await syncPasswordToTwin(db, { kind: 'student', tenantId, email: 'person@example.com' }, 'hash')

    expect(calls.map((c) => c.table)).toEqual(['staff'])
  })

  it('never reaches past the account tenant', async () => {
    const { db, calls } = fakeDb()
    await syncPasswordToTwin(db, { kind: 'staff', tenantId, email: 'person@example.com' }, 'hash')

    expect(calls[0].args.where.tenantId).toBe(tenantId)
  })
})

// M3: copies of the account in other schools (cloud join-school copies the hash)
describe('syncPasswordToCopies', () => {
  /** In-memory rows with updateMany that honours email (case-insensitive) + passwordHash filters. */
  function rowsDb(rows: { staff: any[]; student: any[] }) {
    const table = (name: 'staff' | 'student') => ({
      updateMany: async ({ where, data }: any) => {
        const hit = rows[name].filter(
          (r) => r.email.toLowerCase() === where.email.equals.toLowerCase() && r.passwordHash === where.passwordHash
        )
        hit.forEach((r) => Object.assign(r, data))
        return { count: hit.length }
      },
    })
    return { staff: table('staff'), student: table('student') } as any
  }
  const changedAt = new Date('2026-11-18T10:00:00Z')

  it('updates hash and passwordChangedAt on same-email rows that still hold the old hash, in any tenant', async () => {
    const rows = {
      staff: [
        { tenantId: 'B', email: 'Person@Example.com', passwordHash: 'old', passwordChangedAt: null },
        { tenantId: 'C', email: 'person@example.com', passwordHash: 'old', passwordChangedAt: null },
      ],
      student: [{ tenantId: 'D', email: 'person@example.com', passwordHash: 'old', passwordChangedAt: null }],
    }
    await syncPasswordToCopies(rowsDb(rows), { email: 'person@example.com', previousPasswordHash: 'old' }, 'new', changedAt)

    for (const row of [...rows.staff, ...rows.student]) {
      expect(row.passwordHash).toBe('new')
      expect(row.passwordChangedAt).toEqual(changedAt) // old sessions there are revoked
    }
  })

  it('never touches a same-email account with a different password, or other emails', async () => {
    const rows = {
      staff: [{ tenantId: 'B', email: 'person@example.com', passwordHash: 'someone-elses', passwordChangedAt: null }],
      student: [{ tenantId: 'B', email: 'other@example.com', passwordHash: 'old', passwordChangedAt: null }],
    }
    await syncPasswordToCopies(rowsDb(rows), { email: 'person@example.com', previousPasswordHash: 'old' }, 'new', changedAt)

    expect(rows.staff[0]!.passwordHash).toBe('someone-elses')
    expect(rows.student[0]!.passwordHash).toBe('old')
  })

  it('does nothing when the account had no password (never matches passwordless rows)', async () => {
    const { db, calls } = fakeDb()
    await syncPasswordToCopies(db, { email: 'person@example.com', previousPasswordHash: null }, 'new', changedAt)
    await syncPasswordToCopies(db, { email: 'person@example.com', previousPasswordHash: '' }, 'new', changedAt)
    expect(calls).toHaveLength(0)
  })

  it('filters by the exact previous hash and is not tenant-scoped', async () => {
    const { db, calls } = fakeDb()
    await syncPasswordToCopies(db, { email: 'P@x.io', previousPasswordHash: 'old' }, 'new', changedAt)
    expect(calls.map((c) => c.table).sort()).toEqual(['staff', 'student'])
    for (const call of calls) {
      expect(call.args.where).toEqual({ email: { equals: 'P@x.io', mode: 'insensitive' }, passwordHash: 'old' })
      expect(call.args.data).toEqual({ passwordHash: 'new', passwordChangedAt: changedAt })
    }
  })
})
