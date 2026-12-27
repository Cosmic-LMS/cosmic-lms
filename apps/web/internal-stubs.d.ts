// Type declarations for the optional internal plugin so the open repo
// type-checks even when the package isn't cloned at build time. At runtime,
// imports of `@internal/web/*` resolve to `apps/web/empty.ts` via the
// auto-aliasing in `next.config.js` whenever the `web/` folder is missing.

declare module '@internal/web/init' {
  import type { ComponentType } from 'react'

  interface InternalPluginHost {
    registerSlot: (id: string, component: ComponentType<any>, priority?: number) => void
    authFetch: (url: string, init?: RequestInit & { timeoutMs?: number }) => Promise<Response>
    apiUrl: string
  }

  export function initInternalPlugin(host: InternalPluginHost): Promise<void>
}
