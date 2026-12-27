import { NextResponse } from 'next/server'

const startedAt = Date.now()

export async function GET() {
  const mem = process.memoryUsage()
  const uptimeMin = Math.round((Date.now() - startedAt) / 60_000)

  // Log memory stats — visible in Railway logs for leak monitoring
  if (uptimeMin > 0 && uptimeMin % 10 === 0) {
    console.log(
      `[health] uptime=${uptimeMin}m rss=${mb(mem.rss)} heap=${mb(mem.heapUsed)}/${mb(mem.heapTotal)} external=${mb(mem.external)}`
    )
  }

  return NextResponse.json({
    status: 'ok',
    uptime: `${uptimeMin}m`,
    memory: {
      rss: mb(mem.rss),
      heapUsed: mb(mem.heapUsed),
      heapTotal: mb(mem.heapTotal),
      external: mb(mem.external),
    },
  })
}

function mb(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`
}
