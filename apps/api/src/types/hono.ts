export interface UserContext {
  id: string // alias for userId
  userId: string
  email: string
  roles: string[]
  tenantId: string
  tenantSlug?: string // Added in cloud multi-tenant update
  type: 'staff' | 'student'
}




