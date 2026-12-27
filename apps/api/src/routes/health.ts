import { Hono } from 'hono'
import { getEditionInfo } from '../lib/edition'

const health = new Hono()

/**
 * Liveness probe — this is what platform healthchecks should poll.
 *
 * No auth and no database on purpose: it answers as long as the process can
 * serve requests, which is the only condition a restart actually fixes. Point a
 * healthcheck at readiness instead and a brief database outage restarts every
 * container, each of which comes back up into the same outage.
 *
 * buildId identifies the image this process came from. Deploys reuse moving tags
 * like `dev`, so comparing digests by tag proves nothing about whether the
 * platform pulled the new image — this does.
 */
health.get('/', (c) => {
  const { edition, version } = getEditionInfo()
  return c.json({
    status: 'ok',
    edition,
    version,
    buildId: process.env.BUILD_ID || 'unknown',
  })
})

/**
 * Readiness probe — can this process reach its dependencies?
 * For diagnostics and future traffic gating, not for restart decisions.
 *
 * Prisma is imported here rather than at the top of the file so that liveness
 * keeps the promise it makes above. lib/prisma reads env.DATABASE_URL while the
 * module is evaluated, so a top-level import made this whole route file fail to
 * load whenever the database config was missing or wrong — exactly the state in
 * which the probe is most needed.
 */
health.get('/ready', async (c) => {
  try {
    const { prisma } = await import('../lib/prisma')
    await prisma.$queryRaw`SELECT 1`
    return c.json({ status: 'ready', database: 'up' })
  } catch (error) {
    return c.json(
      {
        status: 'not_ready',
        database: 'down',
        error: error instanceof Error ? error.message : String(error),
      },
      503
    )
  }
})

export default health
