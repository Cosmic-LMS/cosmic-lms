import { afterEach, describe, expect, it } from 'bun:test'
import net from 'node:net'
import pg from 'pg'
import { connectWithWake, isDatabaseUnreachable, wakeOnConnect } from '../../src/lib/db-wake'

const withCode = (code: string) => Object.assign(new Error(`connect ${code}`), { code })
const fast = { timeoutMs: 2_000, firstDelayMs: 10, maxDelayMs: 40 }

describe('isDatabaseUnreachable', () => {
  it('recognises the failure a sleeping Railway Postgres produces', () => {
    const error = new AggregateError([withCode('ETIMEDOUT'), withCode('ECONNREFUSED')])
    expect(isDatabaseUnreachable(error)).toBe(true)
  })

  it('recognises a Postgres that is still starting up', () => {
    expect(isDatabaseUnreachable(withCode('57P03'))).toBe(true)
    expect(isDatabaseUnreachable(new Error('Connection terminated unexpectedly'))).toBe(true)
  })

  it('does not cover errors that waiting cannot fix', () => {
    expect(isDatabaseUnreachable(withCode('28P01'))).toBe(false) // wrong password
    expect(isDatabaseUnreachable(withCode('ENOTFOUND'))).toBe(false)
    expect(isDatabaseUnreachable(new Error('timeout exceeded when trying to connect'))).toBe(false)
    expect(isDatabaseUnreachable(new AggregateError([]))).toBe(false)
    expect(isDatabaseUnreachable('ECONNREFUSED')).toBe(false)
  })
})

describe('connectWithWake', () => {
  it('keeps trying until the database answers', async () => {
    let calls = 0
    const result = await connectWithWake(async () => {
      if (++calls < 4) throw withCode('ECONNREFUSED')
      return 'client'
    }, fast)

    expect(result).toBe('client')
    expect(calls).toBe(4)
  })

  it('fails at once on any other error', async () => {
    let calls = 0
    const attempt = connectWithWake(async () => {
      calls++
      throw withCode('28P01')
    }, fast)

    await expect(attempt).rejects.toThrow('28P01')
    expect(calls).toBe(1)
  })

  it('gives up with the original error when the database stays down', async () => {
    const startedAt = Date.now()
    const attempt = connectWithWake(async () => {
      throw withCode('ECONNREFUSED')
    }, { ...fast, timeoutMs: 150 })

    await expect(attempt).rejects.toThrow('ECONNREFUSED')
    expect(Date.now() - startedAt).toBeLessThan(1_000)
  })
})

// A server that speaks just enough of the Postgres protocol to log a client in
// and answer simple queries.
function fakePostgres(onQuery: () => void) {
  const message = (type: string, body: Buffer) => {
    const head = Buffer.alloc(5)
    head.write(type)
    head.writeInt32BE(body.length + 4, 1)
    return Buffer.concat([head, body])
  }
  const ready = message('Z', Buffer.from('I'))

  return net.createServer((socket) => {
    let loggedIn = false
    socket.on('error', () => {})
    socket.on('data', (data) => {
      if (!loggedIn) {
        loggedIn = true
        socket.write(Buffer.concat([message('R', Buffer.alloc(4)), ready]))
      } else if (data[0] === 0x51 /* Q */) {
        onQuery()
        socket.write(Buffer.concat([message('C', Buffer.from('SELECT 0\0')), ready]))
      }
    })
  })
}

describe('wakeOnConnect', () => {
  const cleanup: Array<() => unknown> = []
  afterEach(async () => {
    for (const fn of cleanup.splice(0).reverse()) await fn()
  })

  async function sleepingDatabase(wakesAfterMs: number) {
    let queries = 0
    const server = fakePostgres(() => { queries++ })
    // Take a free port, then leave it closed until the "database" wakes up.
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as net.AddressInfo
    await new Promise((resolve) => server.close(resolve))

    const timer = setTimeout(() => server.listen(port, '127.0.0.1'), wakesAfterMs)
    const pool = wakeOnConnect(
      new pg.Pool({ host: '127.0.0.1', port, user: 'test', password: 'test', database: 'test' }),
      fast
    )
    cleanup.push(() => clearTimeout(timer), () => server.close(), () => pool.end())
    return { pool, queries: () => queries }
  }

  it('answers pool.query() once the database is awake, running it exactly once', async () => {
    const { pool, queries } = await sleepingDatabase(200)
    await pool.query('SELECT')
    expect(queries()).toBe(1)
  })

  it('hands out a client for transactions and takes it back', async () => {
    const { pool } = await sleepingDatabase(200)
    const client = await pool.connect()
    await client.query('BEGIN')
    client.release()
    expect(pool.totalCount).toBe(1)
    expect(pool.idleCount).toBe(1)
  })

  it('supports the callback form', async () => {
    const { pool } = await sleepingDatabase(0)
    await new Promise<void>((resolve, reject) => {
      pool.connect((error, client, release) => {
        if (error || !client) return reject(error)
        release()
        resolve()
      })
    })
    expect(pool.idleCount).toBe(1)
  })

  it('reports the failure when the database never wakes', async () => {
    const { pool } = await sleepingDatabase(60_000)
    await expect(pool.query('SELECT')).rejects.toThrow('ECONNREFUSED')
  })
})
