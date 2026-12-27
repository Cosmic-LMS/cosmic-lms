'use client';

import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  DEFAULT_THEME,
  THEME_COOKIE,
  parseThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from '@/app/lib/theme';

const LIGHT_QUERY = '(prefers-color-scheme: light)';

// The cookie is the store; every mounted switcher re-reads it on change.
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readPreference(): ThemePreference {
  const raw = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${THEME_COOKIE}=`))
    ?.split('=')[1];
  return parseThemePreference(raw);
}

function resolve(preference: ThemePreference): ResolvedTheme {
  if (preference !== 'system') return preference;
  return window.matchMedia(LIGHT_QUERY).matches ? 'light' : 'dark';
}

function apply(preference: ThemePreference) {
  const resolved = resolve(preference);
  document.documentElement.dataset.theme = resolved;
  // @uiw markdown previews and editors pick their palette from data-color-mode.
  document.documentElement.dataset.colorMode = resolved;
}

/** Theme switching without a reload: the cookie is for the server, the attribute repaints now. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readPreference, () => DEFAULT_THEME);

  // Follow the OS while the preference is "system".
  useEffect(() => {
    if (theme !== 'system') return;
    const media = window.matchMedia(LIGHT_QUERY);
    const onChange = () => apply('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme]);

  const changeTheme = useCallback((next: ThemePreference) => {
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
    apply(next);
    listeners.forEach((listener) => listener());
  }, []);

  return { theme, changeTheme };
}
