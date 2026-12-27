/**
 * Swapping the server out from under the app.
 *
 * Everything the client asks for goes through `fetch`: the API client wraps it
 * in `authFetch`, the auth context calls the Next route handler directly, the
 * AI module hands its own `authFetch` in through DI. One patch covers all
 * three, which is why the demo needs no flag inside any component.
 *
 * Requests that are not ours — fonts, analytics, anything on another origin —
 * go out untouched. Ours are answered locally and never leave the machine.
 */
import type { Locale } from '@/constants/locales'
import type { DemoRole } from './config'
import { answerDemoRequest } from './server'

let installed = false

export function installDemoServer(role: DemoRole, locale: Locale): void {
  if (installed || typeof window === 'undefined') return
  installed = true

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || ''
  const apiOrigin = apiUrl ? safeOrigin(apiUrl) : null
  const network = window.fetch.bind(window)

  const intercept = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const url = new URL(href, window.location.origin)

    const isOwnApi =
      (url.origin === window.location.origin && url.pathname.startsWith('/api/')) ||
      (apiOrigin !== null && url.origin === apiOrigin)

    if (!isOwnApi) return network(input, init)

    const method = (
      init?.method ?? (input instanceof Request ? input.method : 'GET')
    ).toUpperCase()

    let body: Record<string, unknown> = {}
    if (typeof init?.body === 'string') {
      try {
        body = JSON.parse(init.body) as Record<string, unknown>
      } catch {
        // Not json — none of the fields the mock branches on are in there either
      }
    }

    return answerDemoRequest(url, method, body, { role, locale })
  }

  // `fetch` carries a `preconnect` hint that React uses; keeping the original
  // means the patch stays a drop-in replacement rather than a narrower one.
  window.fetch = Object.assign(intercept, { preconnect: window.fetch.preconnect })
}

function safeOrigin(value: string): string | null {
  try {
    return new URL(value).origin
  } catch {
    return null
  }
}
