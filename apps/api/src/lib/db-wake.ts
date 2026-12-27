import type pg from 'pg'

/**
 * Wait for a sleeping database instead of failing the request that woke it.
 *
 * Railway puts an idle Postgres to sleep. The first connection attempt is what
 * wakes it, and until it is up every attempt is refused — so the first visitor
 * after a quiet spell got a 500 (school registration, December 2026) while the
 * same click a few seconds later worked.
 *
 * The retry sits on opening a connection, not on running a query. A connection
 * that never opened has not sent any SQL, so repeating it cannot apply a write
 * twice. Errors from queries themselves are never retried here.
 */

/** How long to keep opening new attempts. Covers a cold Postgres start. */
export const DB_WAKE_TIMEOUT_MS = 20_000

/** Limit for one attempt to open a connection. */
export const DB_CONNECT_TIMEOUT_MS = 10_000

/**
 * The longest a caller can wait for a connection: the last attempt may start
 * right before the window closes and then use its whole own limit. Anything
 * that wraps a query in a timeout has to allow for at least this much.
 */
export const DB_MAX_CONNECT_WAIT_MS = DB_WAKE_TIMEOUT_MS + DB_CONNECT_TIMEOUT_MS

const FIRST_DELAY_MS = 250
const MAX_DELAY_MS = 1_000

const UNREACHABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  // Postgres: cannot_connect_now — "the database system is starting up"
  '57P03',
])

// pg reports these without a code. "timeout exceeded when trying to connect" is
// deliberately absent: that one means the pool is full, not that the database is
// down, and waiting longer would only make the queue worse.
const UNREACHABLE_MESSAGES = [
  'Connection terminated unexpectedly',
  'Connection terminated due to connection timeout',
]

/** Is this a failure to reach the database, as opposed to a refusal by it? */
export function isDatabaseUnreachable(error: unknown): boolean {
  if (!(error instanceof Error)) return false

  const { code } = error as Error & { code?: unknown }
  if (typeof code === 'string' && UNREACHABLE_CODES.has(code)) return true

  // A host with both IPv6 and IPv4 addresses fails with one error per address.
  if (error instanceof AggregateError) {
    return error.errors.length > 0 && error.errors.every(isDatabaseUnreachable)
  }

  return UNREACHABLE_MESSAGES.includes(error.message)
}

interface WakeOptions {
  timeoutMs?: number
  firstDelayMs?: number
  maxDelayMs?: number
}

/** Run `connect`, repeating it while the database is unreachable. */
export async function connectWithWake<T>(
  connect: () => Promise<T>,
  { timeoutMs = DB_WAKE_TIMEOUT_MS, firstDelayMs = FIRST_DELAY_MS, maxDelayMs = MAX_DELAY_MS }: WakeOptions = {}
): Promise<T> {
  const startedAt = Date.now()
  let delay = firstDelayMs

  for (let attempt = 1; ; attempt++) {
    try {
      const connection = await connect()
      if (attempt > 1) {
        console.log(`[db] reachable again after ${Date.now() - startedAt}ms (${attempt} attempts)`)
      }
      return connection
    } catch (error) {
      const outOfTime = Date.now() - startedAt + delay > timeoutMs
      if (outOfTime || !isDatabaseUnreachable(error)) throw error
      if (attempt === 1) console.warn('[db] unreachable, waiting for it to wake up')
    }

    await new Promise((resolve) => setTimeout(resolve, delay))
    delay = Math.min(delay * 2, maxDelayMs)
  }
}

type ConnectCallback = Parameters<pg.Pool['connect']>[0]

/**
 * Make every checkout from the pool wait for a sleeping database.
 *
 * pool.query() goes through pool.connect() internally, so patching this one
 * method covers plain queries and transactions alike.
 */
export function wakeOnConnect(pool: pg.Pool, options?: WakeOptions): pg.Pool {
  const connect = pool.connect.bind(pool) as () => Promise<pg.PoolClient>

  const patched = (callback?: ConnectCallback): Promise<pg.PoolClient> | void => {
    const client = connectWithWake(connect, options)
    if (!callback) return client

    // Hand over outside the promise chain: an exception thrown by the callback
    // must surface as it did before, not come back to it as a connect error.
    client.then(
      (ready) => process.nextTick(callback, undefined, ready, ready.release),
      (error) => process.nextTick(callback, error, undefined, () => {})
    )
  }

  pool.connect = patched as pg.Pool['connect']
  return pool
}
