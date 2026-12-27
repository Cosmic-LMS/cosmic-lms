import { PrismaClient } from '@prisma/client'
import { env } from '../config/env'
import { PrismaPg } from '@prisma/adapter-pg'
import pg from 'pg'
import { DB_CONNECT_TIMEOUT_MS, DB_MAX_CONNECT_WAIT_MS, wakeOnConnect } from './db-wake'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// Pool tuning exists because of a real failure, not as boilerplate.
//
// On Railway the hourly usage-snapshot job failed every single run with
// `ETIMEDOUT` on the first query, while HTTP requests through the same client
// were fine. The difference is idle time: request traffic keeps connections
// warm, an hourly cron does not. The platform network drops the idle TCP
// connection, the pool hands out the dead socket anyway, and the job dies on
// it — after ~400ms, far too fast to be a connect timeout.
//
// - keepAlive stops the network from considering the connection abandoned.
// - idleTimeoutMillis retires connections that were idle long enough to be at
//   risk, so a cron opens a fresh one instead of inheriting a corpse.
// - connectionTimeoutMillis turns "hangs forever waiting for a connection"
//   into a legible error.
// - wakeOnConnect waits for a database that is asleep instead of failing the
//   first request after a quiet spell (see db-wake.ts).
const pool = wakeOnConnect(new pg.Pool({
  connectionString: env.DATABASE_URL,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: DB_CONNECT_TIMEOUT_MS,
}))

// An error on an idle client is emitted on the pool, not on any query. Without
// a listener Node treats it as an unhandled 'error' event and takes the whole
// process down — one dropped connection would restart the API.
pool.on('error', (error) => {
  console.error('[prisma] idle client error:', error)
})

const adapter = new PrismaPg(pool)

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  adapter,
  // Prisma gives a transaction 2s to get a connection by default, which would
  // cut the wait for a sleeping database short. Only the wait is longer; the
  // time a transaction may run for is unchanged.
  transactionOptions: { maxWait: DB_MAX_CONNECT_WAIT_MS },
})

if (env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
