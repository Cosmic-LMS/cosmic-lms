// Auth-specific API client for E2E tests

import { createApiClient } from './api-client.js'

export const createAuthClient = () => {
  const { makeRequest } = createApiClient()

  const registerUser = async (email: string, password: string, roles?: string[], type?: 'staff' | 'student') => {
    // If roles are provided, it must be a staff member
    const userType = roles && roles.length > 0 ? 'staff' : (type || 'student')
    const endpoint = userType === 'staff' ? '/auth/staff/register' : '/auth/student/register'

    const response = await makeRequest(endpoint, {
      method: 'POST',
      body: JSON.stringify({ email, password, roles }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to register: ${error.error || response.statusText}`)
    }

    return response.json()
  }

  const loginUser = async (email: string, password: string, type?: 'staff' | 'student') => {
    const response = await makeRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, type: type || 'student' }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to login: ${error.error || response.statusText}`)
    }

    return response.json()
  }

  const updateUserRoles = async (email: string, roles: string[], adminToken?: string) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }

    if (adminToken) {
      headers.Authorization = `Bearer ${adminToken}`
    }

    const response = await makeRequest(`/auth/users/${encodeURIComponent(email)}/roles`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ roles }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to update roles: ${error.error || response.statusText}`)
    }

    return response.json()
  }

  const deleteUser = async (email: string) => {
    const response = await makeRequest(`/auth/users/${encodeURIComponent(email)}`, {
      method: 'DELETE',
    })

    if (response.status === 404) {
      return
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`Failed to delete user: ${error.error || response.statusText}`)
    }
  }

  return {
    registerUser,
    loginUser,
    updateUserRoles,
    deleteUser,
  }
}

