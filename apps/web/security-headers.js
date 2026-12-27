// Security headers for every page and route handler (wired in next.config.js).
//
// CSP is split on purpose:
// - ENFORCED: only directives that cannot break legitimate content —
//   clickjacking protection (frame-ancestors), no plugins (object-src),
//   no <base> hijacking (base-uri).
// - REPORT-ONLY: a full policy. Content here is open-ended (teacher HTML
//   blocks with external images, Bunny/S3/CDN media, Google Analytics and
//   Yandex Metrika, Sentry, Next inline bootstrap scripts), so enforcing a
//   strict script/connect policy blind would break pages. Violations show in
//   the browser console; tighten and move directives to the enforced header
//   once the console stays clean in production.
//
// frame-ancestors allows Yandex Metrika's Webvisor/click map, which replays
// the page in an iframe on its own domains. Override the whole list with
// CSP_FRAME_ANCESTORS (space-separated, e.g. "'self'" or "'none'"), read at
// build time like the rest of next.config.js.

const DEFAULT_FRAME_ANCESTORS = [
  "'self'",
  'https://metrika.yandex.ru',
  'https://metrika.yandex.com',
  'https://metrica.yandex.com',
  'https://webvisor.com',
  'https://*.webvisor.com',
].join(' ')

export function buildSecurityHeaders(env = process.env) {
  const frameAncestors = env.CSP_FRAME_ANCESTORS?.trim() || DEFAULT_FRAME_ANCESTORS

  const enforcedCsp = [
    `frame-ancestors ${frameAncestors}`,
    "object-src 'none'",
    "base-uri 'self'",
  ].join('; ')

  const reportOnlyCsp = [
    "default-src 'self'",
    // Next injects inline bootstrap scripts; analytics load from their CDNs
    "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://mc.yandex.ru https://yastatic.net",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    // Teacher content and storage/CDN images can live on any HTTPS host
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    // API (may be a sibling subdomain), Bunny HLS, Sentry, analytics
    "connect-src 'self' https: wss:",
    "frame-src 'self' https:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
  ].join('; ')

  return [
    { key: 'Content-Security-Policy', value: enforcedCsp },
    { key: 'Content-Security-Policy-Report-Only', value: reportOnlyCsp },
    // Browsers ignore HSTS over plain http, so local/self-hosted http setups are unaffected
    { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    // X-Frame-Options is deliberately not sent: it cannot allow-list origins
    // (would break Webvisor); frame-ancestors above supersedes it.
  ]
}
