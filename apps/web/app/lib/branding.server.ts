import { env } from '@/src/config/env';
import { BrandingSettings, AnalyticsSettings, ChatWidgetSettings, SupportLinks } from '@/app/api/settings';
import { cache } from 'react';
import { serverFetch } from '@/app/lib/server-fetch';

/**
 * Default branding values used when API is unavailable or returns no data
 */
export const DEFAULT_BRANDING: BrandingSettings = {
  slug: 'cosmic',
  schoolName: 'CosmicLMS',
  schoolTagline: 'Education OS',
  schoolIcon: null,
  schoolLogo: null,
  publicRegistrationEnabled: true,
};

/**
 * Cache tag used for branding data - call revalidateTag('branding')
 * to invalidate the cache when branding is updated.
 */
export const BRANDING_CACHE_TAG = 'branding';

/**
 * Fetch branding settings on the server side.
 * This function is cached per request using React's cache() to prevent
 * duplicate fetches when called multiple times during SSR.
 *
 * Uses the public branding endpoint which works for Community Edition
 * (single-tenant) without authentication.
 *
 * Cache is invalidated via revalidateTag('branding') when branding is updated.
 */
export const DEFAULT_ANALYTICS: AnalyticsSettings = {
  googleAnalyticsId: null,
  yandexMetrikaId: null,
};

export const DEFAULT_CHAT_WIDGET: ChatWidgetSettings = {
  code: null,
};

interface ServerBrandingResult {
  branding: BrandingSettings;
  analytics: AnalyticsSettings;
  chatWidget: ChatWidgetSettings;
  supportLinks: SupportLinks | null;
}

const getServerBrandingData = cache(async (): Promise<ServerBrandingResult> => {
  try {
    const response = await serverFetch(`${env.NEXT_PUBLIC_API_URL}/public/branding`, {
      // Disable Next.js fetch cache - rely on React cache() for request deduplication
      // and revalidateTag for on-demand revalidation after branding updates
      cache: 'no-store',
    });

    if (!response.ok) {
      return { branding: DEFAULT_BRANDING, analytics: DEFAULT_ANALYTICS, chatWidget: DEFAULT_CHAT_WIDGET, supportLinks: null };
    }

    const data = await response.json();
    return {
      branding: data.branding || DEFAULT_BRANDING,
      analytics: data.analytics || DEFAULT_ANALYTICS,
      chatWidget: data.chatWidget || DEFAULT_CHAT_WIDGET,
      supportLinks: data.supportLinks || null,
    };
  } catch {
    return { branding: DEFAULT_BRANDING, analytics: DEFAULT_ANALYTICS, chatWidget: DEFAULT_CHAT_WIDGET, supportLinks: null };
  }
});

export const getServerBranding = cache(async (): Promise<BrandingSettings> => {
  const data = await getServerBrandingData();
  return data.branding;
});

export const getServerAnalytics = cache(async (): Promise<AnalyticsSettings> => {
  const data = await getServerBrandingData();
  return data.analytics;
});

export const getServerChatWidget = cache(async (): Promise<ChatWidgetSettings> => {
  const data = await getServerBrandingData();
  return data.chatWidget;
});

export const getServerSupportLinks = cache(async (): Promise<SupportLinks | null> => {
  const data = await getServerBrandingData();
  return data.supportLinks;
});
