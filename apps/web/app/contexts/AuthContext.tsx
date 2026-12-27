'use client'

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { UserDetails } from '../types/auth'
import { clearAuthToken } from '@/lib/auth-fetch'
import { logout } from '@/lib/api'


interface AuthContextValue {
  userDetails: UserDetails | null
  isLoading: boolean
  error: string | null
  refetch: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue>({
  userDetails: null,
  isLoading: true,
  error: null,
  refetch: async () => {},
})

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [userDetails, setUserDetails] = useState<UserDetails | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchUser = useCallback(async () => {
    try {
      setIsLoading(true)
      const response = await fetch('/api/auth/me', {
        credentials: 'include',
      })

      if (!response.ok) {
        if (response.status === 401) {
          clearAuthToken()
          await logout().catch(() => {})
          setUserDetails(null)
          setError(null)
          return
        }
        throw new Error('Failed to fetch user')
      }

      const data = await response.json()
      setUserDetails(data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
      setUserDetails(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchUser()
  }, [fetchUser])

  return (
    <AuthContext.Provider value={{ userDetails, isLoading, error, refetch: fetchUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
