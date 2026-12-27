/**
 * Cloud Component Loader
 *
 * Dynamically loads cloud-specific components only when Cloud Edition is enabled.
 * This prevents bundling cloud code into the community edition build.
 */

import dynamic, { DynamicOptions } from 'next/dynamic'
import React from 'react'

const isCloudEdition = process.env.NEXT_PUBLIC_CLOUD_EDITION === 'true'

type ComponentModule = { default: React.ComponentType<any> }

/**
 * Dynamically load a cloud component
 * Returns null component if cloud edition is not enabled
 *
 * @param importPath - Path to component relative to cloud/web/ directory
 * @param options - next/dynamic options
 * @returns Dynamic component or null
 */
export function loadCloudComponent(
  importPath: string,
  options?: DynamicOptions<any>
): React.ComponentType<any> {
  if (!isCloudEdition) {
    return () => null
  }

  return dynamic(
    async (): Promise<ComponentModule> => {
      try {
        // Use a switch to map known components to specific imports
        // This avoids Turbopack trying to bundle all files in cloud/web
        switch (importPath) {
          case 'settings/CloudSettingsSection':
            return await import('@cloud/web/settings/CloudSettingsSection') as ComponentModule
          case 'billing/BillingPage':
            return await import('@cloud/web/billing/BillingPage') as ComponentModule
          case 'billing/BillingSettingsPage':
            return await import('@cloud/web/billing/BillingSettingsPage') as ComponentModule
          case 'auth/TenantSelector':
            return await import('@cloud/web/auth/TenantSelector') as ComponentModule
          case 'auth/RoleSelector':
            return await import('@cloud/web/auth/RoleSelector') as ComponentModule
          case 'auth/TenantSlugInput':
            return await import('@cloud/web/auth/TenantSlugInput') as ComponentModule
          case 'auth/SchoolRegisterForm':
            return await import('@cloud/web/auth/SchoolRegisterForm') as ComponentModule
          case 'settings/SlugField':
            return await import('@cloud/web/settings/SlugField') as ComponentModule
          case 'settings/JoinSchoolModal':
            return await import('@cloud/web/settings/JoinSchoolModal') as ComponentModule
          case 'settings/SchoolSwitcher':
            return await import('@cloud/web/settings/SchoolSwitcher') as ComponentModule
          default:
            throw new Error(`Unknown cloud component: ${importPath}`)
        }
      } catch {
        console.warn(`⚠️  Cloud component not found: ${importPath}`)
        console.warn('   Cloud submodule may not be initialized properly')
        // Return empty component on error
        return { default: () => null }
      }
    },
    {
      ssr: true,
      ...options,
    }
  )
}

/**
 * Check if cloud edition is enabled
 */
export function isCloudEditionEnabled(): boolean {
  return isCloudEdition
}
