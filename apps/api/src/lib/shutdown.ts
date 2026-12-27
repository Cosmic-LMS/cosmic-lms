/**
 * Shutdown hook registry.
 *
 * Anything holding state that outlives a single request — schedulers, queues,
 * connection pools — registers here, and the signal handler in index.ts drains
 * them all on SIGTERM. Deliberately generic: the core has no idea which module
 * registered what, so editions and plugins wire themselves in without the core
 * naming them.
 */

export type ShutdownHook = () => void | Promise<void>

interface RegisteredHook {
  name: string
  fn: ShutdownHook
}

const hooks: RegisteredHook[] = []

/**
 * Register a hook to run during shutdown.
 *
 * Hooks run in reverse registration order — later registrations tend to depend
 * on earlier ones, so unwinding backwards is the safe default.
 */
export function onShutdown(name: string, fn: ShutdownHook): void {
  hooks.push({ name, fn })
}

/**
 * Run every hook, sequentially, under one shared deadline.
 *
 * The budget is shared rather than per-hook on purpose: the thing that matters
 * is the platform's grace period before SIGKILL, and a per-hook timeout can
 * overrun it by however many hooks are registered.
 *
 * A hook that throws or times out is logged and the rest still run — a failure
 * to close one thing is never a reason to leak the others.
 *
 * @returns whether every hook finished cleanly within the budget
 */
export async function runShutdownHooks(timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  let clean = true

  for (const { name, fn } of [...hooks].reverse()) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) {
      console.warn(`[Shutdown] Out of time before "${name}" could run`)
      clean = false
      continue
    }

    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        Promise.resolve(fn()),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`timed out after ${remaining}ms`)), remaining)
        }),
      ])
      console.log(`[Shutdown] ${name}: done`)
    } catch (error) {
      console.error(`[Shutdown] ${name}: ${error instanceof Error ? error.message : String(error)}`)
      clean = false
    } finally {
      // Without this a hook that finished fast still keeps the loop alive until
      // its timer fires, which would stretch shutdown to the full budget.
      if (timer) clearTimeout(timer)
    }
  }

  return clean
}

/** Test seam. Not used in production — the process exits instead. */
export function clearShutdownHooks(): void {
  hooks.length = 0
}

/** Number of registered hooks. Exposed for tests and diagnostics. */
export function shutdownHookCount(): number {
  return hooks.length
}
