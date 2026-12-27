// Auth-specific API client functions

import { createApiClient } from './api-client.js'
import type { RegisterData, LoginData } from './types.js'

export const createAuthClient = (baseUrl: string) => {
  const { makeRequest } = createApiClient(baseUrl)

  const registerUser = async (data: RegisterData): Promise<Response> => {
    return makeRequest('/auth/staff/register', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  const loginUser = async (data: LoginData & { type?: 'staff' | 'student' }): Promise<Response> => {
    return makeRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ ...data, type: data.type || 'staff' }),
    })
  }

  const deleteUser = async (email: string): Promise<Response> => {
    return makeRequest(`/auth/staff/${encodeURIComponent(email)}`, {
      method: 'DELETE',
    })
  }

  return {
    registerUser,
    loginUser,
    deleteUser,
    makeRequest, // Expose for custom requests
  }
}

