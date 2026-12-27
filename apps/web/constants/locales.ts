export const locales = ['en', 'ru'] as const;
export type Locale = (typeof locales)[number];

// Locale for a visitor with no cookie and no matching Accept-Language.
// REGION=ru builds (NEXT_PUBLIC_REGION, inlined at build time) default to
// Russian; everything else keeps English.
export const defaultLocale: Locale = process.env.NEXT_PUBLIC_REGION === 'ru' ? 'ru' : 'en';

export function isLocale(value: string | undefined | null): value is Locale {
  return !!value && locales.includes(value as Locale);
}

/**
 * Pick the best locale from the Accept-Language header, e.g.
 * "ru-RU,ru;q=0.9,en;q=0.8" → "ru". Returns null when nothing matches.
 */
export function localeFromAcceptLanguage(
  acceptLanguage: string | undefined | null
): Locale | null {
  if (!acceptLanguage) return null;

  for (const part of acceptLanguage.split(',')) {
    const tag = (part.split(';')[0] ?? '').trim().toLowerCase();
    const base = tag.split('-')[0];
    if (isLocale(base)) return base;
  }

  return null;
}

/**
 * Cookie first (explicit user choice), then the browser's Accept-Language.
 * Both the middleware and the next-intl request config resolve the locale this
 * way — the cookie the middleware sets only reaches the browser with the
 * response, so the very first request has to fall back to the header.
 */
export function resolveLocale(
  cookieLocale: string | undefined | null,
  acceptLanguage: string | undefined | null
): Locale {
  if (isLocale(cookieLocale)) return cookieLocale;
  return localeFromAcceptLanguage(acceptLanguage) ?? defaultLocale;
}
