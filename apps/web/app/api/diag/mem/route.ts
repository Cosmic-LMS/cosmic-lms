import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * In-process memory diagnostics for the frontend runtime.
 *
 * The prod container's RSS climbs with traffic and never comes back down. The
 * host-side sampler only sees RSS from outside, which cannot tell a JS-heap
 * leak apart from native memory the allocator refuses to return to the OS.
 * Comparing rss against heapUsed over time settles that.
 *
 * Disabled unless MEM_DIAG_TOKEN is set. The token goes in the `x-diag-token`
 * header or a `token` query param; anything else gets a 404 so the endpoint
 * stays invisible.
 */

const mb = (bytes: number) => Math.round((bytes / 1024 / 1024) * 10) / 10

type JscStats = {
  heapSize: number
  heapCapacity: number
  extraMemorySize: number
  objectCount: number
  protectedObjectCount: number
  globalObjectCount: number
  protectedGlobalObjectCount: number
  objectTypeCounts: Record<string, number>
  protectedObjectTypeCounts: Record<string, number>
}

/**
 * Type histograms are what name a leak: a count that climbs across GCs points at
 * the type holding the memory. Trimmed to the biggest entries so a sample stays
 * one log line — anything leaking climbs into the top soon enough.
 */
const topTypes = (counts: Record<string, number> | undefined, limit: number) =>
  Object.fromEntries(
    Object.entries(counts ?? {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
  )

async function readJscStats(): Promise<Record<string, unknown> | null> {
  try {
    // bun:jsc exists only under the bun runtime, and the bundler must not try to
    // resolve it at build time — hence the specifier built at runtime.
    const specifier = ['bun', 'jsc'].join(':')
    const mod = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ specifier)
    const stats: JscStats = mod.heapStats()

    return {
      heapSizeMB: mb(stats.heapSize),
      heapCapacityMB: mb(stats.heapCapacity),
      extraMemorySizeMB: mb(stats.extraMemorySize),
      objectCount: stats.objectCount,
      protectedObjectCount: stats.protectedObjectCount,
      globalObjectCount: stats.globalObjectCount,
      protectedGlobalObjectCount: stats.protectedGlobalObjectCount,
      objectTypes: topTypes(stats.objectTypeCounts, 40),
      protectedObjectTypes: topTypes(stats.protectedObjectTypeCounts, 40),
    }
  } catch {
    // Not bun, or bun:jsc unavailable — process.memoryUsage() alone still answers
    // the heap-versus-native question.
    return null
  }
}

export async function GET(request: NextRequest) {
  const expected = process.env.MEM_DIAG_TOKEN
  if (!expected) {
    return new NextResponse(null, { status: 404 })
  }

  const provided =
    request.headers.get('x-diag-token') || request.nextUrl.searchParams.get('token')

  if (provided !== expected) {
    return new NextResponse(null, { status: 404 })
  }

  const mem = process.memoryUsage()

  return NextResponse.json(
    {
      uptimeSec: Math.round(process.uptime()),
      rssMB: mb(mem.rss),
      heapTotalMB: mb(mem.heapTotal),
      heapUsedMB: mb(mem.heapUsed),
      externalMB: mb(mem.external),
      arrayBuffersMB: mb(mem.arrayBuffers),
      jsc: await readJscStats(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
