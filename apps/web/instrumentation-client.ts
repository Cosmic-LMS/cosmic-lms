// Cloud Edition extension point for client-side monitoring.
//
// This replaces sentry.client.config.ts, which Next 15.3+ no longer loads —
// the old file sat in the repo looking wired up while the client SDK was never
// bundled at all, so browser errors went nowhere.
//
// Community builds have no cloud/ directory: the import throws, the catch
// swallows it, and the app runs without any monitoring.

type RouterTransitionHook = (href: string, navigationType: string) => void

let routerTransitionStart: RouterTransitionHook | undefined

try {
  const monitoring = await import('@cloud/web/monitoring/sentry.client')
  monitoring.initSentryClient()
  routerTransitionStart = monitoring.onRouterTransitionStart
} catch {
  // Community edition — no monitoring
}

// Next reads this export by name, so it has to exist whether or not the cloud
// module loaded. Forwarding keeps the community build free of the import.
export function onRouterTransitionStart(href: string, navigationType: string): void {
  routerTransitionStart?.(href, navigationType)
}
