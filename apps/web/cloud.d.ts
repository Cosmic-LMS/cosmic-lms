/**
 * Type declarations for @cloud/* modules.
 *
 * These modules are only available in the Cloud Edition.
 * In the Community Edition, dynamic imports will fail at runtime
 * but TypeScript will still compile successfully with these declarations.
 */

declare module '@cloud/web/settings/CloudSettingsSection' {
  import { ComponentType } from 'react'
  const CloudSettingsSection: ComponentType<Record<string, unknown>>
  export default CloudSettingsSection
}

declare module '@cloud/web/billing/BillingPage' {
  import { ComponentType } from 'react'
  const BillingPage: ComponentType<Record<string, unknown>>
  export default BillingPage
}

declare module '@cloud/web/billing/BillingSettingsPage' {
  import { ComponentType } from 'react'
  const BillingSettingsPage: ComponentType<Record<string, unknown>>
  export default BillingSettingsPage
}

declare module '@cloud/web/auth/TenantSelector' {
  import { ComponentType } from 'react'
  interface TenantOption {
    id: string
    slug: string
    schoolName: string
    schoolIcon?: string | null
  }
  interface TenantSelectorProps {
    tenants: TenantOption[]
    onSelect: (tenantId: string) => void
    onBack?: () => void
    loading?: boolean
    labels?: Record<string, string>
  }
  const TenantSelector: ComponentType<TenantSelectorProps>
  export default TenantSelector
}

declare module '@cloud/web/auth/RoleSelector' {
  import { ComponentType } from 'react'
  interface RoleSelectorProps {
    onSelectCreateSchool: () => void
    onSelectJoinStudent: () => void
    onSignIn?: () => void
    labels?: Record<string, string>
  }
  const RoleSelector: ComponentType<RoleSelectorProps>
  export default RoleSelector
}

declare module '@cloud/web/auth/TenantSlugInput' {
  import { ComponentType } from 'react'
  interface TenantSlugInputProps {
    value: string
    onChange: (value: string) => void
    onValidTenant?: (tenant: any) => void
    verifyTenant?: (slug: string) => Promise<{ exists: boolean; tenant?: any }>
    required?: boolean
    disabled?: boolean
    error?: string
    labels?: Record<string, string>
  }
  const TenantSlugInput: ComponentType<TenantSlugInputProps>
  export default TenantSlugInput
}

declare module '@cloud/web/auth/SchoolRegisterForm' {
  import { ComponentType } from 'react'
  interface SchoolRegisterFormProps {
    onSubmit: (data: {
      schoolName: string
      slug: string
      email: string
      password: string
      firstName?: string
      lastName?: string
    }) => Promise<void>
    onSignIn?: () => void
    loading?: boolean
    error?: string
    labels?: Record<string, string | Record<string, string> | undefined>
  }
  const SchoolRegisterForm: ComponentType<SchoolRegisterFormProps>
  export default SchoolRegisterForm
}

declare module '@cloud/web/settings/SlugField' {
  import { ComponentType } from 'react'
  interface SlugFieldProps {
    value: string
    onChange: (value: string) => void
    labels?: {
      label?: string
      hint?: string
    }
  }
  const SlugField: ComponentType<SlugFieldProps>
  export default SlugField
}

declare module '@cloud/web/settings/JoinSchoolModal' {
  import { ComponentType } from 'react'
  interface SchoolInfo {
    slug: string
    schoolName: string
    schoolIcon?: string | null
    schoolTagline?: string
  }
  interface JoinSchoolModalProps {
    isOpen: boolean
    onClose: () => void
    onJoin: (tenantSlug: string) => Promise<{ success: boolean; error?: string }>
    verifyTenant: (slug: string) => Promise<{ exists: boolean; tenant?: SchoolInfo }>
    labels?: Record<string, string>
  }
  const JoinSchoolModal: ComponentType<JoinSchoolModalProps>
  export default JoinSchoolModal
}

declare module '@cloud/web/settings/SchoolSwitcher' {
  import { ComponentType } from 'react'
  interface SchoolInfo {
    id: string
    slug: string
    schoolName: string
    schoolIcon?: string | null
    schoolTagline?: string
  }
  interface SchoolSwitcherProps {
    currentSchool: SchoolInfo
    schools: SchoolInfo[]
    onSwitchSchool: (schoolId: string) => void
    onJoinSchool: () => void
    isLoading?: boolean
    labels?: Record<string, string>
  }
  const SchoolSwitcher: ComponentType<SchoolSwitcherProps>
  export default SchoolSwitcher
}

declare module '@cloud/messages/*/cloud-settings.json' {
  const messages: Record<string, string>
  export default messages
}

declare module '@cloud/messages/*/billing.json' {
  const messages: Record<string, string>
  export default messages
}

declare module '@cloud/messages/*/auth.json' {
  const messages: Record<string, string>
  export default messages
}
