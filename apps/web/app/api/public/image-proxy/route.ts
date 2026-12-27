import { NextRequest, NextResponse } from 'next/server'
import { serverFetch } from '@/app/lib/server-fetch'

// Default allowed domains for common storage providers + localhost
// Additional domains can be added via IMAGE_PROXY_ALLOWED_DOMAINS env var (comma-separated)
const DEFAULT_STORAGE_DOMAINS = [
  'cloudfront.net',       // AWS CloudFront CDN
  's3.amazonaws.com',     // AWS S3
  'storage.beget.cloud',  // Beget cloud storage
]

const ALLOWED_DOMAINS = [
  ...DEFAULT_STORAGE_DOMAINS,
  'localhost',
  '127.0.0.1',
  ...(process.env.IMAGE_PROXY_ALLOWED_DOMAINS?.split(',').map(d => d.trim()).filter(Boolean) || [])
]

// Allowed image content types
const ALLOWED_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'image/avif'
]

// Simple in-memory rate limiter (per IP, 60 requests per minute)
const rateLimitMap = new Map<string, { count: number; resetAt: number }>()
const RATE_LIMIT = 60
const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX_ENTRIES = 10_000

function checkRateLimit(ip: string): boolean {
  const now = Date.now()
  const record = rateLimitMap.get(ip)

  if (!record || now > record.resetAt) {
    // Evict all expired entries if map is getting large
    if (rateLimitMap.size >= RATE_LIMIT_MAX_ENTRIES) {
      for (const [key, val] of rateLimitMap) {
        if (now > val.resetAt) rateLimitMap.delete(key)
      }
    }
    // Hard cap: if still too large after cleanup, reject
    if (rateLimitMap.size >= RATE_LIMIT_MAX_ENTRIES) {
      return false
    }
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS })
    return true
  }

  if (record.count >= RATE_LIMIT) {
    return false
  }

  record.count++
  return true
}

// Cleanup old entries every minute
setInterval(() => {
  const now = Date.now()
  for (const [ip, record] of rateLimitMap) {
    if (now > record.resetAt) {
      rateLimitMap.delete(ip)
    }
  }
}, 60_000)

/**
 * Check if hostname matches allowed domain
 * Matches exact domain or subdomain (e.g., "d123.cloudfront.net" matches "cloudfront.net")
 */
function isDomainAllowed(hostname: string): boolean {
  return ALLOWED_DOMAINS.some(d => hostname === d || hostname.endsWith('.' + d))
}

export async function GET(request: NextRequest) {
  // Rate limiting
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
             request.headers.get('x-real-ip') ||
             'unknown'

  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  const url = request.nextUrl.searchParams.get('url')

  if (!url) {
    return NextResponse.json({ error: 'URL required' }, { status: 400 })
  }

  // Validate URL and domain
  let urlObj: URL
  try {
    urlObj = new URL(url)

    // Only allow http/https protocols
    if (!['http:', 'https:'].includes(urlObj.protocol)) {
      return NextResponse.json({ error: 'Invalid protocol' }, { status: 400 })
    }

    if (!isDomainAllowed(urlObj.hostname)) {
      return NextResponse.json({ error: 'Domain not allowed' }, { status: 403 })
    }
  } catch {
    return NextResponse.json({ error: 'Invalid URL' }, { status: 400 })
  }

  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 10_000) // 10s timeout

    const response = await serverFetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'CosmicLMS-ImageProxy/1.0'
      }
    })
    clearTimeout(timeoutId)

    if (!response.ok) {
      return NextResponse.json({ error: 'Failed to fetch' }, { status: response.status })
    }

    const contentType = response.headers.get('content-type')?.split(';')[0]?.trim() || 'application/octet-stream'

    // Only allow image content types
    if (!ALLOWED_CONTENT_TYPES.includes(contentType)) {
      return NextResponse.json({ error: 'Not an image' }, { status: 400 })
    }

    const buffer = await response.arrayBuffer()

    // Limit response size (10MB max)
    if (buffer.byteLength > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'Image too large' }, { status: 400 })
    }

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400',
        'Access-Control-Allow-Origin': '*',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return NextResponse.json({ error: 'Request timeout' }, { status: 504 })
    }
    console.error('[Image Proxy] Error:', error)
    return NextResponse.json({ error: 'Proxy failed' }, { status: 500 })
  }
}
