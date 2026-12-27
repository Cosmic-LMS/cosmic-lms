import { describe, it, expect, beforeEach } from 'bun:test'
import {
  onShutdown,
  runShutdownHooks,
  clearShutdownHooks,
  shutdownHookCount,
} from '../../src/lib/shutdown'

describe('shutdown hooks', () => {
  beforeEach(() => {
    clearShutdownHooks()
  })

  it('runs hooks in reverse registration order', async () => {
    const order: string[] = []
    onShutdown('first', () => {
      order.push('first')
    })
    onShutdown('second', () => {
      order.push('second')
    })

    const clean = await runShutdownHooks(1000)

    // Later registrations tend to depend on earlier ones, so they unwind first
    expect(order).toEqual(['second', 'first'])
    expect(clean).toBe(true)
  })

  it('awaits async hooks before returning', async () => {
    let finished = false
    onShutdown('slow', async () => {
      await new Promise((resolve) => setTimeout(resolve, 30))
      finished = true
    })

    await runShutdownHooks(1000)

    expect(finished).toBe(true)
  })

  it('keeps running the remaining hooks when one throws', async () => {
    const ran: string[] = []
    onShutdown('healthy', () => {
      ran.push('healthy')
    })
    onShutdown('broken', () => {
      throw new Error('nope')
    })

    const clean = await runShutdownHooks(1000)

    // 'broken' registered last so it runs first, then must not block 'healthy'
    expect(ran).toEqual(['healthy'])
    expect(clean).toBe(false)
  })

  it('cuts off a hook that outlives the budget and reports it', async () => {
    onShutdown('hangs', () => new Promise(() => {}))

    const startedAt = Date.now()
    const clean = await runShutdownHooks(50)
    const elapsed = Date.now() - startedAt

    expect(clean).toBe(false)
    // The point of the budget is bounding the wait, not merely flagging it
    expect(elapsed).toBeLessThan(500)
  })

  it('shares one budget across hooks instead of giving each its own', async () => {
    onShutdown('hangs', () => new Promise(() => {}))
    onShutdown('also hangs', () => new Promise(() => {}))

    const startedAt = Date.now()
    await runShutdownHooks(60)
    const elapsed = Date.now() - startedAt

    // Two hooks, one 60ms budget: a per-hook timeout would take ~120ms and
    // overrun the platform grace period by however many hooks are registered
    expect(elapsed).toBeLessThan(150)
  })

  it('does not stretch shutdown to the full budget when hooks finish early', async () => {
    onShutdown('quick', () => {})

    const startedAt = Date.now()
    await runShutdownHooks(5000)

    expect(Date.now() - startedAt).toBeLessThan(200)
  })

  it('tracks how many hooks are registered', () => {
    expect(shutdownHookCount()).toBe(0)
    onShutdown('one', () => {})
    expect(shutdownHookCount()).toBe(1)
  })
})
