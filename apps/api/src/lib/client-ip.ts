import type { Context } from 'hono'

/**
 * Client IP for rate limiting and logging.
 *
 * X-Forwarded-For is a list every proxy APPENDS to, so only the right-most
 * entries were written by infrastructure we trust; anything to their left is
 * whatever the client sent. Taking the first entry (the old behaviour) let any
 * client pick its own rate-limit bucket by sending a fake header.
 *
 * Configuration (env):
 * - TRUSTED_CLIENT_IP_HEADER: a header set by the edge that always overwrites
 *   client input, e.g. `cf-connecting-ip` (Cloudflare) or `x-real-ip` when
 *   your proxy sets it. Takes precedence when present.
 * - TRUSTED_PROXY_HOPS (default 1): how many trusted proxies append to
 *   X-Forwarded-For in front of the API. The client IP is the entry
 *   TRUSTED_PROXY_HOPS positions from the right.
 *     1 = one reverse proxy (Traefik/nginx/Railway edge) → last entry.
 *         The web app's server-side proxy forwards the client IP it resolved
 *         as a single-entry X-Forwarded-For over the internal network, which
 *         also resolves correctly with 1.
 *     2 = CDN + reverse proxy, or web app → public API URL through Traefik.
 *     0 = API exposed directly, ignore X-Forwarded-For and use the socket IP.
 */
export function trustedProxyHops(): number {
  const raw = process.env.TRUSTED_PROXY_HOPS
  if (raw === undefined || raw === '') return 1
  const n = Number.parseInt(raw, 10)
  return Number.isFinite(n) && n >= 0 ? n : 1
}

/** Pure helper: pick the client IP from an X-Forwarded-For value. */
export function ipFromForwardedFor(xff: string | undefined | null, hops: number): string | null {
  if (!xff || hops <= 0) return null
  const parts = xff.split(',').map((p) => p.trim()).filter(Boolean)
  if (parts.length === 0) return null
  // Fewer entries than trusted hops: the left-most one is the closest we have
  // to the client, and it was still written by a trusted proxy.
  const index = Math.max(0, parts.length - hops)
  return parts[index] ?? null
}

function socketIp(c: Context): string | null {
  try {
    // Bun.serve passes the server as env; requestIP gives the peer address
    const server = (c.env as any)?.requestIP ? (c.env as any) : null
    const info = server?.requestIP?.(c.req.raw)
    return info?.address ?? null
  } catch {
    return null
  }
}

export function getClientIp(c: Context): string {
  const trustedHeader = process.env.TRUSTED_CLIENT_IP_HEADER?.trim()
  if (trustedHeader) {
    const value = c.req.header(trustedHeader)?.split(',')[0]?.trim()
    if (value) return value
  }

  const fromXff = ipFromForwardedFor(c.req.header('x-forwarded-for'), trustedProxyHops())
  return fromXff || socketIp(c) || 'unknown'
}
