'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { UserDetails } from '../types/auth'
import { withReturnUrl } from '../lib/return-url'

interface UseRoleGuardOptions {
  userDetails: UserDetails | null
  isAuthLoading: boolean
  allowedRoles?: string[]
  redirectTo?: string
  unauthorizedRedirect?: string
}

interface UseRoleGuardResult {
  isAuthorized: boolean
  isChecking: boolean
}

export function useRoleGuard({
  userDetails,
  isAuthLoading,
  allowedRoles = [],
  redirectTo = '/login',
  unauthorizedRedirect = '/',
}: UseRoleGuardOptions): UseRoleGuardResult {
  const [isAuthorized, setIsAuthorized] = useState(false)
  const [isChecking, setIsChecking] = useState(true)
  const redirectedRef = useRef<{ type: 'auth' | 'role' | null }>({ type: null })

  const rolesSignature = useMemo(() => allowedRoles.join('|'), [allowedRoles])

  const requiredRoles = useMemo(() => {
    if (!rolesSignature) {
      return [] as string[]
    }
    return rolesSignature.split('|').filter(Boolean)
  }, [rolesSignature])

  useEffect(() => {
    if (isAuthLoading) {
      setIsAuthorized(false)
      setIsChecking(true)
      return
    }

    if (!userDetails) {
      setIsAuthorized(false)
      setIsChecking(true)
      if (redirectedRef.current.type !== 'auth') {
        redirectedRef.current = { type: 'auth' }
        // Append auth_error flag so middleware knows the token was rejected by the API
        // and clears the cookie instead of redirecting back (preventing a loop).
        // returnUrl brings the user back to this page once they sign in again.
        const separator = redirectTo.includes('?') ? '&' : '?'
        window.location.href = withReturnUrl(`${redirectTo}${separator}auth_error=1`)
      }
      return
    }

    if (redirectedRef.current.type === 'auth') {
      redirectedRef.current = { type: null }
    }

    if (requiredRoles.length > 0) {
      const userRoles = userDetails.roles || []
      const hasRequiredRole = userRoles.some((role) => requiredRoles.includes(role))

      if (!hasRequiredRole) {
        setIsAuthorized(false)
        setIsChecking(true)
        if (redirectedRef.current.type !== 'role') {
          redirectedRef.current = { type: 'role' }
          window.location.href = unauthorizedRedirect
        }
        return
      }
    }

    if (redirectedRef.current.type === 'role') {
      redirectedRef.current = { type: null }
    }

    setIsAuthorized(true)
    setIsChecking(false)
  }, [
    userDetails,
    isAuthLoading,
    requiredRoles,
    redirectTo,
    unauthorizedRedirect,
  ])

  return { isAuthorized, isChecking }
}
