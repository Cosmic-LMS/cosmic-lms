/**
 * Client IP as seen by the web server, for forwarding to the API.
 *
 * The API rate-limits by client IP (login, password reset, …). Route handlers
 * and /api/proxy call the API server-to-server, so without this every request
 * arrived with no X-Forwarded-For and all users shared one rate-limit bucket.
 *
 * Mirrors apps/api/src/lib/client-ip.ts: X-Forwarded-For entries are appended
 * by each proxy, so only the right-most TRUSTED_PROXY_HOPS entries are
 * trustworthy (default 1 = one reverse proxy in front of the web app). An edge
 * header that always overwrites client input (TRUSTED_CLIENT_IP_HEADER, e.g.
 * cf-connecting-ip) wins when configured.
 */
export function resolveClientIp(headers: Headers): string | null {
  const trustedHeader = process.env.TRUSTED_CLIENT_IP_HEADER?.trim()
  if (trustedHeader) {
    const value = headers.get(trustedHeader)?.split(',')[0]?.trim()
    if (value) return value
  }

  const raw = process.env.TRUSTED_PROXY_HOPS
  const parsed = raw ? Number.parseInt(raw, 10) : 1
  const hops = Number.isFinite(parsed) && parsed >= 0 ? parsed : 1
  if (hops === 0) return null

  const parts = (headers.get('x-forwarded-for') || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
  if (parts.length === 0) return null
  return parts[Math.max(0, parts.length - hops)] ?? null
}

/** Headers to add to a server-side API call so the API sees the real client. */
export function clientIpHeaders(headers: Headers): Record<string, string> {
  const ip = resolveClientIp(headers)
  return ip ? { 'X-Forwarded-For': ip } : {}
}
