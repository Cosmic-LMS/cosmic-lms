import type { Context, Next } from 'hono';
import { getEmailTranslations, type EmailLocale } from '../lib/email/i18n';
import { getClientIp } from '../lib/client-ip';

interface RateLimitStore {
  [key: string]: {
    count: number;
    resetTime: number;
  };
}

type RateLimitMessageKey = 'default' | 'auth' | 'passwordReset' | 'passwordResetConfirm' | 'api' | 'upload' | 'assignmentSubmission';

interface RateLimitOptions {
  windowMs: number;  // Time window in milliseconds
  max: number;       // Max requests per window
  messageKey?: RateLimitMessageKey;  // Key for localized message from i18n
  keyGenerator?: (c: Context) => string;  // Function to generate unique key
}

/**
 * Get locale from Accept-Language header
 */
function getLocale(c: Context): EmailLocale {
  const acceptLanguage = c.req.header('Accept-Language') || ''
  return acceptLanguage.toLowerCase().includes('ru') ? 'ru' : 'en'
}

// In-memory store (for single instance)
// For production with multiple instances, use Redis
const stores: Map<string, RateLimitStore> = new Map();

// Track cleanup intervals to prevent memory leaks
const cleanupIntervals: Map<string, NodeJS.Timeout> = new Map();

function getStore(name: string): RateLimitStore {
  if (!stores.has(name)) {
    stores.set(name, {});
  }
  return stores.get(name)!;
}

function cleanupStore(store: RateLimitStore) {
  const now = Date.now();
  for (const key in store) {
    if (store[key] && store[key].resetTime < now) {
      delete store[key];
    }
  }
}

/**
 * Setup periodic cleanup for a store (only once per store)
 */
function setupCleanup(storeName: string, windowMs: number) {
  // Only setup cleanup once per store
  if (!cleanupIntervals.has(storeName)) {
    const store = getStore(storeName);
    const interval = setInterval(() => cleanupStore(store), windowMs);
    cleanupIntervals.set(storeName, interval);
  }
}

/**
 * Shutdown all rate limit stores and cleanup intervals
 * Call this during application shutdown to prevent memory leaks
 */
export function shutdownRateLimit() {
  // Clear all intervals
  cleanupIntervals.forEach((interval) => clearInterval(interval));
  cleanupIntervals.clear();

  // Clear all stores
  stores.clear();
}

/**
 * Reset a specific rate limit store (useful for testing)
 */
export function resetRateLimitStore(storeName: string) {
  const store = stores.get(storeName);
  if (store) {
    for (const key in store) {
      delete store[key];
    }
  }
}

/**
 * Rate limiting middleware for Hono
 */
export function rateLimit(options: RateLimitOptions, storeName: string = 'default') {
  const {
    windowMs,
    max,
    messageKey = 'default',
    // Client IP from trusted proxy hops only (see lib/client-ip.ts) — the
    // first X-Forwarded-For entry is client-controlled.
    keyGenerator = (c) => getClientIp(c),
  } = options;

  const store = getStore(storeName);

  // Setup cleanup only once per store
  setupCleanup(storeName, windowMs);

  return async (c: Context, next: Next) => {
    // Skip rate limiting in test environment
    if (process.env.NODE_ENV === 'test') {
      await next();
      return;
    }

    const key = keyGenerator(c);
    const now = Date.now();

    // Get or create entry
    if (!store[key] || store[key].resetTime < now) {
      store[key] = {
        count: 0,
        resetTime: now + windowMs,
      };
    }

    store[key].count++;

    // Set rate limit headers
    const remaining = Math.max(0, max - store[key].count);
    const resetTime = Math.ceil(store[key].resetTime / 1000);

    c.header('X-RateLimit-Limit', max.toString());
    c.header('X-RateLimit-Remaining', remaining.toString());
    c.header('X-RateLimit-Reset', resetTime.toString());

    // Check if over limit
    if (store[key].count > max) {
      c.header('Retry-After', Math.ceil((store[key].resetTime - now) / 1000).toString());
      const locale = getLocale(c);
      const t = getEmailTranslations(locale);
      return c.json({ error: t.rateLimit[messageKey] }, 429);
    }

    await next();
  };
}

/**
 * Stricter rate limit for auth endpoints (login, register)
 * 5 requests per minute per IP
 */
export const authRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5,
  messageKey: 'auth',
}, 'auth');

/**
 * Rate limit for password reset request (forgot password)
 * 5 requests per 15 minutes per IP
 */
export const passwordResetRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  messageKey: 'passwordReset',
}, 'password-reset');

/**
 * Rate limit for password reset confirmation (setting new password)
 * Higher limit since the token itself provides protection:
 * - Token is 32 chars (nanoid) - brute-force infeasible
 * - Token is single-use - deleted after successful reset
 * - Token expires after 24 hours
 * 50 requests per 15 minutes per IP allows many users behind NAT
 */
export const passwordResetConfirmRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50,
  messageKey: 'passwordResetConfirm',
}, 'password-reset-confirm');

/**
 * General API rate limit
 * 100 requests per minute per IP
 */
export const apiRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100,
  messageKey: 'api',
}, 'api');

/**
 * Rate limit for file uploads
 * 10 uploads per minute per user
 */
export const uploadRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  messageKey: 'upload',
}, 'upload');

/**
 * Rate limit for assignment submissions
 * 10 submissions per minute per user (prevents spam)
 */
export const assignmentSubmissionRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  messageKey: 'assignmentSubmission',
}, 'assignment-submission');
