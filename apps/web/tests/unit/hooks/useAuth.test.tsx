import '../../setup'

import { describe, it, expect, beforeEach, afterEach, vi } from 'bun:test'
import { render, waitFor } from '@testing-library/react'
import React, { useEffect } from 'react'
import { AuthProvider, useAuth } from '../../../app/contexts/AuthContext'
import type { UserDetails } from '../../../app/types/auth'

interface AuthSnapshot {
  userDetails: UserDetails | null
  isLoading: boolean
  error: string | null
}

const TestHarness = ({ onUpdate }: { onUpdate: (state: AuthSnapshot) => void }) => {
  const state = useAuth()

  useEffect(() => {
    onUpdate(state)
  }, [state, onUpdate])

  return null
}

const collectStates = async () => {
  const snapshots: AuthSnapshot[] = []
  render(
    <AuthProvider>
      <TestHarness onUpdate={(state) => snapshots.push(state)} />
    </AuthProvider>
  )
  await waitFor(() => {
    const last = snapshots.at(-1)
    expect(last).toBeDefined()
    expect(last?.isLoading).toBe(false)
  })
  return snapshots
}

describe('useAuth hook', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    globalThis.fetch = originalFetch
  })

  afterEach(() => {
    vi.restoreAllMocks()
    globalThis.fetch = originalFetch
  })

  it('resolves with user details when API succeeds', async () => {
    const user: UserDetails = {
      id: 'user-1',
      email: 'test@example.com',
      firstName: 'Test',
      lastName: 'User',
      roles: ['student'],
      tenantId: 'tenant-1',
    }

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(user), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    )
    globalThis.fetch = (mockFetch as unknown) as typeof globalThis.fetch

    const snapshots = await collectStates()
    const last = snapshots.at(-1)

    expect(mockFetch).toHaveBeenCalledWith('/api/auth/me', expect.any(Object))
    expect(last?.userDetails).toEqual(user)
    expect(last?.error).toBeNull()
  })

  it('clears user when API returns 401', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    )
    globalThis.fetch = (mockFetch as unknown) as typeof globalThis.fetch

    const snapshots = await collectStates()
    const last = snapshots.at(-1)

    expect(last?.userDetails).toBeNull()
    expect(last?.error).toBeNull()
  })

  it('reports error when request rejects', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error('network down'))
    globalThis.fetch = (mockFetch as unknown) as typeof globalThis.fetch

    const snapshots = await collectStates()
    const last = snapshots.at(-1)

    expect(last?.userDetails).toBeNull()
    expect(last?.error).toBe('network down')
  })
})
