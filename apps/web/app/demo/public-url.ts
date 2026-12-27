import type { NextRequest } from 'next/server'

/**
 * An absolute URL that points back at the address the visitor is actually using.
 *
 * `request.url` is the URL the container received, and behind a proxy that is
 * the internal one — on Railway it comes through as `http://0.0.0.0:3000`. A
 * redirect built from it sends the browser to a host that exists only inside
 * the network, which is exactly what happened to the demo entry route: picking
 * a seat threw the visitor at `https://0.0.0.0:3000/review`.
 *
 * The forwarded headers carry the public address, so they win when present.
 */
export function publicUrl(request: NextRequest, path: string): URL {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  if (!host) return new URL(path, request.url)

  const proto = request.headers.get('x-forwarded-proto') ?? 'https'
  return new URL(path, `${proto}://${host}`)
}
