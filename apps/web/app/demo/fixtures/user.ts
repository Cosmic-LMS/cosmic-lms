/**
 * Who the guest is while they look around.
 *
 * One invented person per seat rather than one person wearing three hats: the
 * product decides what to show from `roles`, and a single fixture holding all
 * three would show a student the admin's navigation and make the tour a lie
 * about what a student's day looks like.
 *
 * The ids are strings that read as made up on sight. If a demo id ever reaches
 * a real request, nobody should have to check the database to know it is noise.
 */
import type { UserDetails } from '@/app/types/auth'
import type { DemoRole } from '../config'

export const DEMO_TENANT_ID = 'demo-tenant-0000-0000-000000000000'

const USERS: Record<DemoRole, UserDetails> = {
  student: {
    id: 'demo-student',
    email: 'student@demo.cosmiclms.app',
    firstName: 'Alex',
    lastName: 'Rivera',
    avatarUrl: null,
    roles: ['student'],
    tenantId: DEMO_TENANT_ID,
  },
  teacher: {
    id: 'demo-teacher',
    email: 'teacher@demo.cosmiclms.app',
    firstName: 'Mira',
    lastName: 'Kovalenko',
    avatarUrl: null,
    // Teachers reach the editor and the review queue, and the product checks
    // for exactly this pair — see requireEditorAccess on the API side.
    roles: ['teacher'],
    tenantId: DEMO_TENANT_ID,
  },
  admin: {
    id: 'demo-admin',
    email: 'admin@demo.cosmiclms.app',
    firstName: 'Sam',
    lastName: 'Okafor',
    avatarUrl: null,
    roles: ['admin'],
    tenantId: DEMO_TENANT_ID,
  },
}

export function demoUser(role: DemoRole): UserDetails {
  return USERS[role]
}
