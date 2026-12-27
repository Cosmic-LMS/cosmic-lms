import { secureHeaders } from 'hono/secure-headers'

// Security headers. The API answers JSON (plus Swagger UI at /docs and media
// such as subtitles/uploads that the web app loads cross-origin), so:
// - frame-ancestors 'none' + X-Frame-Options DENY: nothing frames the API;
// - no CORP/COOP/COEP: they would block the web app's cross-origin media loads;
// - no script/style CSP so Swagger UI keeps working.
export const apiSecureHeaders = secureHeaders({
  contentSecurityPolicy: { frameAncestors: ["'none'"], objectSrc: ["'none'"], baseUri: ["'none'"] },
  xFrameOptions: 'DENY',
  strictTransportSecurity: 'max-age=31536000; includeSubDomains',
  referrerPolicy: 'strict-origin-when-cross-origin',
  crossOriginResourcePolicy: false,
  crossOriginOpenerPolicy: false,
  crossOriginEmbedderPolicy: false,
  originAgentCluster: false,
  xDownloadOptions: false,
  xPermittedCrossDomainPolicies: false,
  removePoweredBy: true,
})
