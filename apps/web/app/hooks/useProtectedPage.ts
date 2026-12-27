'use client'

import { useCallback } from 'react'
import { logout } from '@/lib/api'
import { clearAuthToken } from '@/lib/auth-fetch'
import { useAuth } from '@/app/hooks/useAuth'
import { useRoleGuard } from './useRoleGuard'

interface UseProtectedPageOptions {
  allowedRoles?: string[]
  redirectTo?: string
  unauthorizedRedirect?: string
}

export function useProtectedPage(options: UseProtectedPageOptions = {}) {
  const { userDetails, isLoading: isAuthLoading } = useAuth()
  const { isAuthorized, isChecking } = useRoleGuard({
    userDetails,
    isAuthLoading,
    allowedRoles: options.allowedRoles,
    redirectTo: options.redirectTo,
    unauthorizedRedirect: options.unauthorizedRedirect,
  })

  // Branding is loaded by SchoolSettingsProvider on mount — no need to refresh here

  const handleLogout = useCallback(async () => {
    try {
      await logout()
    } catch (error) {
      console.error('Logout failed:', error)
    }
    // Clear non-httpOnly cookie client-side as fallback
    clearAuthToken()
    // auth_error=1 tells middleware to clear any remaining httpOnly cookie
    window.location.href = '/login?auth_error=1'
  }, [])

  return {
    userDetails,
    handleLogout,
    isLoading: isAuthLoading || isChecking,
    canRender: isAuthorized && Boolean(userDetails),
  }
}
