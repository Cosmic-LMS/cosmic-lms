export interface UserDetails {
  id: string
  email: string
  firstName?: string | null
  lastName?: string | null
  avatarUrl?: string | null
  roles: string[]
  tenantId: string
}

