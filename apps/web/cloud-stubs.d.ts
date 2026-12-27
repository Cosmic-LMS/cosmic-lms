// Type declarations for cloud edition modules (community build stubs)
declare module '@cloud/web/providers' {
  import { ReactNode } from 'react'
  export const CloudProviders: React.ComponentType<{ children: ReactNode }>
}

declare module '@cloud/web/instrumentation' {
  export function register(): Promise<void>
  export function onRequestError(...args: unknown[]): Promise<void>
}

declare module '@cloud/web/error-reporting' {
  export function reportError(error: Error & { digest?: string }): void
}

declare module '@cloud/web/auth/*' {
  const component: React.ComponentType<any>
  export default component
}

declare module '@cloud/web/billing/*' {
  const component: React.ComponentType<any>
  export default component
}

declare module '@cloud/web/settings/*' {
  const component: React.ComponentType<any>
  export default component
}

declare module '@cloud/web/monitoring/*' {
  export function initSentryClient(): void
  export function initSentryServer(): void
  export function onRouterTransitionStart(href: string, navigationType: string): void
}

declare module '@cloud/messages/*' {
  const messages: Record<string, unknown>
  export default messages
}
