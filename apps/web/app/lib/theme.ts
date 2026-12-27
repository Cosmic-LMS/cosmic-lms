export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

export const THEME_COOKIE = 'theme';
export const DEFAULT_THEME: ThemePreference = 'dark';

export function parseThemePreference(value: string | undefined | null): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : DEFAULT_THEME;
}

/**
 * Runs in <head> before first paint. The server already renders data-theme for
 * an explicit choice; this resolves "system" against the OS setting so the page
 * never flashes the wrong theme.
 */
export const themeBootScript = `try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(\\w+)/),p=m?m[1]:'${DEFAULT_THEME}';if(p==='system')p=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';if(p==='light'||p==='dark'){var d=document.documentElement.dataset;d.theme=p;d.colorMode=p}}catch(e){}`;
