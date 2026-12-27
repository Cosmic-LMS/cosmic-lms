'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { ViewState } from '@/app/types';

/**
 * Centralized navigation hook for ViewState-based routing.
 * Use this instead of defining handleNavigate in each page component.
 */
export function useViewNavigation() {
  const router = useRouter();

  const navigate = useCallback((view: ViewState) => {
    switch (view) {
      case ViewState.DASHBOARD:
        router.push('/dashboard');
        break;
      case ViewState.LIBRARY:
        router.push('/library');
        break;
      case ViewState.PROFILE:
        router.push('/profile');
        break;
      case ViewState.EDITOR:
        router.push('/editor');
        break;
      case ViewState.SCHOOL_SETTINGS:
        router.push('/settings/school');
        break;
      case ViewState.SETTINGS:
        router.push('/settings');
        break;
      default:
        // Fallback for any unknown view states
        router.push('/dashboard');
        break;
    }
  }, [router]);

  return { navigate };
}
