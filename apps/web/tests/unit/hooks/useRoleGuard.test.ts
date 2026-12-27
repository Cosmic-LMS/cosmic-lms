import '../../setup'
import { describe, it, expect, afterEach, beforeEach } from 'bun:test'
import { renderHook, cleanup } from '@testing-library/react'
import { useRoleGuard } from '@/app/hooks/useRoleGuard'
import type { UserDetails } from '@/app/types/auth'

// Track redirects
let redirects: string[] = []
const originalWindow = globalThis.window
const originalLocation = globalThis.window?.location

function makeUser(overrides: Partial<UserDetails> = {}): UserDetails {
  return {
    id: '1',
    email: 'test@test.com',
    firstName: 'Test',
    lastName: 'User',
    roles: ['student'],
    ...overrides,
  } as UserDetails
}

describe('useRoleGuard', () => {
  beforeEach(() => {
    redirects = []
    Object.defineProperty(globalThis, 'window', {
      value: {
        ...globalThis.window,
        location: {
          ...originalLocation,
          get href() { return 'http://localhost:3000' },
          set href(val: string) { redirects.push(val) },
        },
      },
      writable: true,
      configurable: true,
    })
  })

  afterEach(() => {
    cleanup()
    // Restore the real window object (a spread copy would lose prototype methods
    // such as dispatchEvent and break every test file that runs afterwards)
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      writable: true,
      configurable: true,
    })
  })

  // -- Loading state --
  it('returns isChecking=true, isAuthorized=false while auth is loading', () => {
    const { result } = renderHook(() => useRoleGuard({
      userDetails: null,
      isAuthLoading: true,
    }))
    expect(result.current.isChecking).toBe(true)
    expect(result.current.isAuthorized).toBe(false)
    expect(redirects).toEqual([])
  })

  // -- No user after loading --
  it('redirects to /login with auth_error when no user', () => {
    renderHook(() => useRoleGuard({
      userDetails: null,
      isAuthLoading: false,
    }))
    expect(redirects).toEqual(['/login?auth_error=1'])
  })

  it('uses custom redirectTo path', () => {
    renderHook(() => useRoleGuard({
      userDetails: null,
      isAuthLoading: false,
      redirectTo: '/custom-login',
    }))
    expect(redirects).toEqual(['/custom-login?auth_error=1'])
  })

  it('appends auth_error with & when redirectTo has existing query params', () => {
    renderHook(() => useRoleGuard({
      userDetails: null,
      isAuthLoading: false,
      redirectTo: '/login?from=editor',
    }))
    expect(redirects).toEqual(['/login?from=editor&auth_error=1'])
  })

  // -- Authorized (no role check) --
  it('authorizes any authenticated user when no roles specified', () => {
    const { result } = renderHook(() => useRoleGuard({
      userDetails: makeUser(),
      isAuthLoading: false,
    }))
    expect(result.current.isAuthorized).toBe(true)
    expect(result.current.isChecking).toBe(false)
    expect(redirects).toEqual([])
  })

  // -- Role matching --
  it('authorizes user with matching role', () => {
    const { result } = renderHook(() => useRoleGuard({
      userDetails: makeUser({ roles: ['admin', 'teacher'] }),
      isAuthLoading: false,
      allowedRoles: ['admin'],
    }))
    expect(result.current.isAuthorized).toBe(true)
  })

  it('authorizes when user has one of multiple allowed roles', () => {
    const { result } = renderHook(() => useRoleGuard({
      userDetails: makeUser({ roles: ['teacher'] }),
      isAuthLoading: false,
      allowedRoles: ['admin', 'teacher'],
    }))
    expect(result.current.isAuthorized).toBe(true)
  })

  // -- Role denied --
  it('redirects to unauthorizedRedirect when role does not match', () => {
    renderHook(() => useRoleGuard({
      userDetails: makeUser({ roles: ['student'] }),
      isAuthLoading: false,
      allowedRoles: ['admin'],
      unauthorizedRedirect: '/dashboard',
    }))
    expect(redirects).toEqual(['/dashboard'])
  })

  it('defaults unauthorizedRedirect to /', () => {
    renderHook(() => useRoleGuard({
      userDetails: makeUser({ roles: ['student'] }),
      isAuthLoading: false,
      allowedRoles: ['admin'],
    }))
    expect(redirects).toEqual(['/'])
  })

  // -- Edge cases: roles --
  it('handles empty roles array → redirect', () => {
    renderHook(() => useRoleGuard({
      userDetails: makeUser({ roles: [] }),
      isAuthLoading: false,
      allowedRoles: ['admin'],
    }))
    expect(redirects).toEqual(['/'])
  })

  it('handles undefined roles → redirect', () => {
    renderHook(() => useRoleGuard({
      userDetails: makeUser({ roles: undefined as any }),
      isAuthLoading: false,
      allowedRoles: ['admin'],
    }))
    expect(redirects).toEqual(['/'])
  })

  // -- State transitions --
  it('transitions from loading → authorized when user arrives', () => {
    const { result, rerender } = renderHook(
      (props) => useRoleGuard(props),
      { initialProps: { userDetails: null as UserDetails | null, isAuthLoading: true } }
    )

    expect(result.current.isChecking).toBe(true)
    expect(result.current.isAuthorized).toBe(false)

    // User loads
    rerender({ userDetails: makeUser(), isAuthLoading: false })
    expect(result.current.isAuthorized).toBe(true)
    expect(result.current.isChecking).toBe(false)
    expect(redirects).toEqual([])
  })

  it('transitions from loading → redirect when no user', () => {
    const { result, rerender } = renderHook(
      (props) => useRoleGuard(props),
      { initialProps: { userDetails: null as UserDetails | null, isAuthLoading: true } }
    )

    expect(redirects).toEqual([])

    rerender({ userDetails: null, isAuthLoading: false })
    expect(result.current.isAuthorized).toBe(false)
    expect(redirects).toEqual(['/login?auth_error=1'])
  })

  // -- Double redirect prevention --
  it('does not redirect twice for the same auth failure', () => {
    const { rerender } = renderHook(
      (props) => useRoleGuard(props),
      { initialProps: { userDetails: null as UserDetails | null, isAuthLoading: false } }
    )

    expect(redirects).toEqual(['/login?auth_error=1'])

    // Re-render with same props — should NOT redirect again
    rerender({ userDetails: null, isAuthLoading: false })
    expect(redirects).toEqual(['/login?auth_error=1'])
  })

  it('does not redirect twice for the same role failure', () => {
    const props = {
      userDetails: makeUser({ roles: ['student'] }) as UserDetails | null,
      isAuthLoading: false,
      allowedRoles: ['admin'],
    }
    const { rerender } = renderHook((p) => useRoleGuard(p), { initialProps: props })

    expect(redirects).toEqual(['/'])

    rerender(props)
    expect(redirects).toEqual(['/'])
  })
})
